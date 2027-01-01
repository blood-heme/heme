#import <Foundation/Foundation.h>
#include <dlfcn.h>

// The app bundles the translator beside its executable.
static NSDictionary *hemeNaga(NSString *source) {
    static char *(*compile)(const void *, size_t);
    static void (*release)(char *);
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        NSString *dir = NSBundle.mainBundle.executablePath.stringByDeletingLastPathComponent;
        void *lib = dlopen([dir stringByAppendingPathComponent:@"libheme_naga.dylib"].fileSystemRepresentation, RTLD_NOW | RTLD_LOCAL);
        if (lib) {
            compile = dlsym(lib, "heme_compile");
            release = dlsym(lib, "heme_release");
        }
    });
    if (!compile || !release) return @{@"error":@"Naga is missing. Rebuild the application."};
    NSData *input = [source dataUsingEncoding:NSUTF8StringEncoding];
    char *result = compile(input.bytes, input.length);
    NSData *json = [NSData dataWithBytes:result length:strlen(result)];
    release(result);
    return [NSJSONSerialization JSONObjectWithData:json options:0 error:nil];
}
