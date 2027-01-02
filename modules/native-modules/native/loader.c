#include <CommonCrypto/CommonDigest.h>
#include <unistd.h>
#include <dlfcn.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "heme_v1.h"

// The editor loads on its UI thread. Pin one image per distinct library so
// runtime and UI registrations share a handle, even after a project reload.
typedef struct Image {
    unsigned char digest[CC_SHA256_DIGEST_LENGTH];
    void *handle;
    struct Image *next;
} Image;

static void *open_image(const uint8_t *bytes, uint64_t length, char *error, size_t capacity) {
    static Image *images;
    unsigned char digest[CC_SHA256_DIGEST_LENGTH];
    if (!length || length > UINT32_MAX) {
        snprintf(error, capacity, "Invalid native module size.");
        return NULL;
    }
    CC_SHA256(bytes, (CC_LONG)length, digest);
    for (Image *it = images; it; it = it->next)
        if (!memcmp(it->digest, digest, sizeof digest)) return it->handle;

    char name[] = "/tmp/heme-XXXXXXXX.dylib";
    int fd = mkstemps(name, 6);
    if (fd < 0) {
        snprintf(error, capacity, "Cannot create temporary module.");
        return NULL;
    }
    while (length) {
        ssize_t n = write(fd, bytes, length);
        if (n <= 0) break;
        bytes += n;
        length -= n;
    }
    int failed = close(fd);
    void *handle = NULL;
    if (failed || length) snprintf(error, capacity, "Cannot write temporary module.");
    else {
        handle = dlopen(name, RTLD_NOW | RTLD_LOCAL);
        if (!handle) snprintf(error, capacity, "%s", dlerror());
    }
    unlink(name);
    if (handle) {
        Image *image = malloc(sizeof *image);
        if (!image) { dlclose(handle); return NULL; }
        memcpy(image->digest, digest, sizeof digest);
        image->handle = handle;
        image->next = images;
        images = image;
    }
    return handle;
}

uint64_t heme_modules_open(const uint8_t *bytes, uint64_t length, uint64_t abi,
                          uint64_t size, uint64_t minimum, const uint64_t *caps, uint64_t words, uint8_t *error, uint64_t capacity) {
    void *image = open_image(bytes, length, (char *)error, capacity);
    if (!image) return 0;
    HemeModuleEntryV1 entry = (HemeModuleEntryV1)dlsym(image, "heme_module_v1");
    if (!entry) {
        snprintf((char *)error, capacity, "Missing heme_module_v1. Rebuild this pre-v1 module.");
        return 0;
    }
    if (!minimum || minimum > size || size > UINT32_MAX || words % 4 ||
        words > (SIZE_MAX - sizeof(HemeRequestV1)) / sizeof(uint64_t)) return 0;
    size_t request_bytes = sizeof(HemeRequestV1) + words * sizeof(uint64_t);
    HemeRequestV1 *request = malloc(request_bytes);
    void *table = calloc(1, size);
    if (!request || !table) { free(request); free(table); return 0; }
    request->output = (uintptr_t)table;
    request->capacity = size;
    if (words) memcpy(request->capabilities, caps, words * sizeof(uint64_t));
    uint32_t used = entry((uintptr_t)request, request_bytes, abi);
    free(request);
    // Treat the payload as opaque. Blood can place optional fields first.
    // The consumer specifies the smallest complete prefix it can safely read.
    if (used < minimum || used > size) {
        snprintf((char *)error, capacity, "Unsupported HEME interface or incompatible capability.");
        free(table);
        return 0;
    }
    // Keep successful images loaded: nodes, bindings and actions retain callbacks.
    return (uintptr_t)table;
}

void heme_modules_release(uint64_t table) { free((void *)(uintptr_t)table); }
