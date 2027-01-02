// A frozen third-party v1 consumer. Intentionally independent of host headers.
#include <stdint.h>
static uint64_t calls;
static uint64_t invoke(void) { return ++calls; }
uint32_t heme_module_v1(uint64_t request, uint64_t bytes, uint64_t id) {
    const uint64_t *p = (const uint64_t *)(uintptr_t)request;
    if (id != UINT64_C(0x48454d4500010001) || bytes < 16 ||
        (bytes - 16) % 32 || p[1] < 8) return 0;
    for (uint64_t i = 2; i < bytes / 8; i += 4) {
        if (p[i] == 100 && p[i+1] == 1 && p[i+2] >= 2 && p[i+3] >= 8) {
            *(uintptr_t *)(uintptr_t)p[0] = (uintptr_t)invoke;
            return 8;
        }
    }
    return 0;
}
