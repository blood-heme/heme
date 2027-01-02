#include <assert.h>
#include "../native/loader.c"

int main(int argc, char **argv) {
    assert(argc == 2);
    FILE *file = fopen(argv[1], "rb");
    assert(file);
    fseek(file, 0, SEEK_END);
    long n = ftell(file);
    rewind(file);
    uint8_t *image = malloc(n);
    assert(image && fread(image, 1, n, file) == (size_t)n);
    fclose(file);
    uint8_t error[256];
    uint64_t host[] = {101, 1, 0, 8, 100, 1, 3, 16};
#define OPEN(id,size,count) heme_modules_open(image,n,id,size,8,host,count,error,sizeof error)
    assert(!OPEN(HEME_EDITOR_V1,16,8));
    assert(!OPEN(HEME_RUNTIME_V1,4,8));
    assert(!OPEN(HEME_RUNTIME_V1,16,7));
    assert(!OPEN(HEME_RUNTIME_V1,16,4));
    assert(!heme_modules_open(image,n,HEME_RUNTIME_V1,16,16,host,8,error,sizeof error));
    uint64_t table = OPEN(HEME_RUNTIME_V1,16,8);
    assert(table && !((uintptr_t *)table)[1]);
    uint64_t (*callback)(void) = (void *)*(uintptr_t *)table;
    heme_modules_release(table);
    host[5] = 2;
    assert(!OPEN(HEME_RUNTIME_V1,16,8));
    host[5] = 1; host[6] = 1;
    assert(!OPEN(HEME_RUNTIME_V1,16,8));
    host[6] = 2; host[7] = 4;
    assert(!OPEN(HEME_RUNTIME_V1,16,8));
    free(image);
    for (unsigned i = 1; i <= 10000; ++i) assert(callback() == i);
    puts("Frozen v1 module passed discovery, rejection and pinned callback checks.");
}
