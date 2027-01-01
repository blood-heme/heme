#import <Foundation/Foundation.h>
#import <Metal/Metal.h>
#import <QuartzCore/CAMetalLayer.h>

@interface HemeMetal : NSObject
@property(nonatomic, readonly) id<MTLDevice> device;
- (BOOL)upload:(const uint32_t *)pixels count:(NSUInteger)count;
- (BOOL)draw:(const uint32_t *)words length:(NSUInteger)n
      target:(id<MTLTexture>)target drawable:(id<CAMetalDrawable>)drawable;
- (id<MTLTexture>)texture:(NSUInteger)width height:(NSUInteger)height;
@end
