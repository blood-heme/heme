#ifndef HEME_V1_H
#define HEME_V1_H
#include <stdint.h>

// macOS 64-bit. All lengths in bytes. Borrowed for the duration of the call.
// The requested interface defines the payload format, independent of discovery.
typedef struct {
    uint64_t id, major, minor, bytes;
} HemeCapabilityV1;

typedef struct {
    uint64_t output, capacity;
    HemeCapabilityV1 capabilities[];
} HemeRequestV1;

// Return the initialized prefix length (zero declines the request).
typedef uint32_t (*HemeModuleEntryV1)(uint64_t request, uint64_t bytes, uint64_t interface_id);
#define HEME_RUNTIME_V1 UINT64_C(0x48454d4500010001)
#define HEME_EDITOR_V1  UINT64_C(0x48454d4500010002)
#define HEME_RUNTIME_V2 UINT64_C(0x48454d4500020001)
#define HEME_EDITOR_V2  UINT64_C(0x48454d4500020002)
#endif
