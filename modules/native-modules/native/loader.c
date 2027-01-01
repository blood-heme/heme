#include <CommonCrypto/CommonDigest.h>
#include <unistd.h>
#include <dlfcn.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef uint32_t (*HemeModuleEntry)(uint64_t, uint64_t, uint64_t);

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
                          uint64_t size, uint8_t *error, uint64_t capacity) {
    void *image = open_image(bytes, length, (char *)error, capacity);
    if (!image) return 0;
    HemeModuleEntry entry = (HemeModuleEntry)dlsym(image, "heme_module_entry");
    if (!entry) {
        snprintf((char *)error, capacity, "Missing heme_module_entry.");
        return 0;
    }
    void *table = calloc(1, size);
    if (!table || !entry((uintptr_t)table, size, abi)) {
        snprintf((char *)error, capacity, "Incompatible HEME module ABI.");
        free(table);
        return 0;
    }
    // Keep successful images loaded: nodes, bindings and actions retain callbacks.
    return (uintptr_t)table;
}

void heme_modules_release(uint64_t table) { free((void *)(uintptr_t)table); }
