#import "metal.h"
#import "font.inc"
#import "naga.h"
NSDictionary *heme_metal_compile(NSString *source) { return hemeNaga(source); }

#define HEME_MSL(...) @#__VA_ARGS__
static NSString *const shader =
#include "sprites.inc"
;

@implementation HemeMetal {
    id<MTLCommandQueue> _queue;
    id<MTLRenderPipelineState> _pipeline, _mesh, _customMesh;
    id<MTLDepthStencilState> _depthTest;
    id<MTLTexture> _depth;
    id<MTLBuffer> _texels;
    NSData *_source;
    id<MTLComputePipelineState> _store;
    id<MTLTexture> _dummy;
    NSDictionary *_sources;
    id<MTLRenderPipelineState> _custom;
}
- (instancetype)init {
    self = [super init];
    if (!self || !(_device = MTLCreateSystemDefaultDevice())) return nil;
    _dummy = [self texture:1 height:1];
    _queue = [_device newCommandQueue];
    MTLDepthStencilDescriptor *depth = [MTLDepthStencilDescriptor new];
    depth.depthCompareFunction = MTLCompareFunctionLess;
    depth.depthWriteEnabled = YES;
    _depthTest = [_device newDepthStencilStateWithDescriptor:depth];
    NSString *base = shader;
    for (NSString *hook in @[@"HEME_CUSTOM_FUNCTIONS;",@"HEME_CUSTOM_CALLS;",@"HEME_VERTEX_CALLS;",@"HEME_MESH_CALLS;",@"HEME_PROJECT_CALLS;"])
        base = [base stringByReplacingOccurrencesOfString:hook withString:@""];
    _pipeline = [self pipeline:base custom:NO];
    return _pipeline && _queue ? self : nil;
}
#include "custom.inc"
- (id<MTLRenderPipelineState>)pipeline:(NSString *)source custom:(BOOL)custom {
    NSError *error = nil;
    id<MTLLibrary> lib = [_device newLibraryWithSource:source options:nil error:&error];
    if (!lib) { NSLog(@"HEME shader: %@", error); return nil; }
    if (!_store) _store = [_device newComputePipelineStateWithFunction:[lib newFunctionWithName:@"storeTarget"] error:&error];
    if (!_store) { NSLog(@"HEME target: %@",error); return nil; }
    MTLRenderPipelineDescriptor *desc = [MTLRenderPipelineDescriptor new];
    desc.vertexFunction = [lib newFunctionWithName:@"sprite_vertex"];
    desc.fragmentFunction = [lib newFunctionWithName:@"sprite_fragment"];
    MTLRenderPipelineColorAttachmentDescriptor *color = desc.colorAttachments[0];
    color.pixelFormat = MTLPixelFormatBGRA8Unorm;
    color.blendingEnabled = YES;
    color.sourceRGBBlendFactor = MTLBlendFactorSourceAlpha;
    color.destinationRGBBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
    color.sourceAlphaBlendFactor = MTLBlendFactorOne;
    color.destinationAlphaBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
    id<MTLRenderPipelineState> result = [_device newRenderPipelineStateWithDescriptor:desc error:&error];
    if (!result) { NSLog(@"HEME pipeline: %@", error); return nil; }
    desc.vertexFunction = [lib newFunctionWithName:@"meshVS"];
    desc.fragmentFunction = [lib newFunctionWithName:@"meshFS"];
    desc.depthAttachmentPixelFormat = MTLPixelFormatDepth32Float;
    id<MTLRenderPipelineState> mesh = [_device newRenderPipelineStateWithDescriptor:desc error:&error];
    if (!mesh) { NSLog(@"HEME mesh pipeline: %@",error); return nil; }
    if (custom) _customMesh = mesh;
    else _mesh = mesh;
    return result;
}
- (BOOL)upload:(const uint32_t *)pixels count:(NSUInteger)count {
    if (!count) { _texels = nil; _source = nil; return YES; }
    NSUInteger bytes = count * sizeof(uint32_t);
    if (_texels.length == bytes && !memcmp(_source ? _source.bytes : _texels.contents, pixels, bytes)) return YES;
    _source = nil;
    _texels = [_device newBufferWithBytes:pixels length:bytes options:MTLResourceStorageModeShared];
    return _texels != nil;
}
- (id<MTLTexture>)texture:(NSUInteger)width height:(NSUInteger)height {
    if (!width || !height || width > 16384 || height > 16384) return nil;
    MTLTextureDescriptor *d = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatBGRA8Unorm width:width height:height mipmapped:NO];
    d.usage = MTLTextureUsageRenderTarget | MTLTextureUsageShaderRead | MTLTextureUsagePixelFormatView;
    return [_device newTextureWithDescriptor:d];
}
- (BOOL)draw:(const uint32_t *)words length:(NSUInteger)n
      target:(id<MTLTexture>)target drawable:(id<CAMetalDrawable>)drawable {
    id<MTLCommandBuffer> cb = [_queue commandBuffer];
    if (n >= 12 && words[n-1] == 0x48455254 && words[n-2] >= 4+12ull*words[3] && words[n-2] <= n-8) {
        NSUInteger start = words[n-2];
        if (!_source && _texels) _source = [NSData dataWithBytes:_texels.contents length:_texels.length];
        for (NSUInteger i=start; i<n-2;) {
            if (n-2-i < 6) return NO;
            uint32_t offset=words[i++], size=words[i++], w=words[i], h=words[i+1];
            if (!w || !h || w>16384 || h>16384 || (uint64_t)w*h>16777216 || size<4 || size>n-2-i || offset+(uint64_t)w*h>_texels.length/4) return NO;
            id<MTLTexture> image=[self texture:w height:h];
            if (![self encode:words+i length:size target:image buffer:cb]) return NO;
            id<MTLComputeCommandEncoder> store=[cb computeCommandEncoder];
            [store setComputePipelineState:_store];
            [store setTexture:image atIndex:0];
            [store setBuffer:_texels offset:0 atIndex:0];
            [store setBytes:&offset length:4 atIndex:1];
            [store dispatchThreadgroups:MTLSizeMake((w+7)/8,(h+7)/8,1) threadsPerThreadgroup:MTLSizeMake(8,8,1)];
            [store endEncoding];
            i+=size;
        }
        n=start;
    }
    if (![self encode:words length:n target:target buffer:cb]) return NO;
    if (drawable) [cb presentDrawable:drawable];
    [cb commit];
    if (drawable) return YES;
    [cb waitUntilCompleted];
    return cb.status == MTLCommandBufferStatusCompleted;
}

- (BOOL)encode:(const uint32_t *)words length:(NSUInteger)n
        target:(id<MTLTexture>)target buffer:(id<MTLCommandBuffer>)cb {
    if (!target || n < 4 || words[0] != target.width || words[1] != target.height) return NO;
    NSUInteger used = 4 + (NSUInteger)words[3]*12;
    if (used > n) return NO;
    NSUInteger length = used, maskEnd = 0;
    NSUInteger objects = 0, scene = words[3], factor = 1;
    NSMutableDictionary *sources = nil;
    for (NSUInteger i = 4; i < used; i += 12) {
        const uint32_t *s = words+i;
        if (s[11] & 0x80000000u) {
            if (n <= used+words[3]) return NO;
            length = words[used];
            NSUInteger table = words[used+1+(i-4)/12];
            if (length > n || table <= used+words[3] || table >= length ||
                words[table] > (length-table-1)/3) return NO;
            if (s[11] & 0x40000000u) {
                NSUInteger pos = table+1+3*(NSUInteger)words[table];
                if (pos+3 > length || words[pos+1] > length-pos-3) return NO;
                NSNumber *key = @(words[pos]);
                pos += 2+words[pos+1];
                NSUInteger size = words[pos++];
                if (size > length-pos) return NO;
                if (!sources) sources = [NSMutableDictionary new];
                if (!sources[key]) {
                    NSMutableData *code = [NSMutableData dataWithLength:size];
                    for (NSUInteger j=0;j<size;j++) ((uint8_t *)code.mutableBytes)[j] = words[pos+j];
                    sources[key] = code;
                }
            }
            for (NSUInteger j = 0; j < words[table]; ++j) {
                const uint32_t *image = words+table+1+3*j;
                if ((uint64_t)image[0]*image[1]+image[2] > _texels.length/4) return NO;
            }
        }
        if (s[10] >= 4) {
            if (s[10] > 11 || i != 4+objects*12) return NO;
            objects++;
            continue;
        }
        if (!s[4] && s[7] && s[8]) {
            if (s[7]!=words[0] || s[8]!=words[1] || (s[3]!=1 && s[3]!=2)) return NO;
            if (scene == words[3]) { scene = (i-4)/12; factor = s[3]; }
            continue;
        }
        if (scene != words[3]) return NO;
        if (s[11]&0x20000000u) {
            if (!(s[11]&0x80000000u)) return NO;
            NSUInteger table=words[used+1+(i-4)/12];
            if (table<used+words[3]+9) return NO;
            const uint32_t *m=words+table-8;
            if (!m[0] || !m[1] || !m[6] || !m[7] || !s[7] || !s[8]) return NO;
            if (s[4]!=0xfffffffdu && (!words[table] || s[4]!=words[table+1] || s[3]!=words[table+3] ||
                (uint64_t)s[5]+m[0]>s[4] || (uint64_t)s[6]+m[1]>words[table+2])) return NO;
            continue;
        }
        if (s[4] == 0xfffffffeu) {
            uint64_t pixels=(uint64_t)s[7]*s[8];
            if (!pixels || pixels>4194304 || s[3]<used || s[3]+(pixels+3)/4>n || s[11]) return NO;
            maskEnd=MAX(maskEnd,s[3]+(pixels+3)/4);
            continue;
        }
        if (s[4] == UINT32_MAX && s[7] == 5 && s[8] == 7) continue;
        uint64_t bottom = (uint64_t)s[6]+s[8];
        if ((uint64_t)s[5]+s[7] > s[4] || bottom > UINT32_MAX ||
            s[3]+bottom*s[4] > _texels.length/4) return NO;
    }
    id<MTLRenderPipelineState> pipeline = sources ? [self customPipeline:sources] : _pipeline;
    if (!pipeline) return NO;

    length=MAX(length,maskEnd);
    id<MTLBuffer> records = nil;
    if (length*4 > 4096) {
        records = [_device newBufferWithBytes:words length:length*4 options:MTLResourceStorageModeShared];
        if (!records) return NO;
    }
    id<MTLTexture> previous = _dummy, scratch[2] = {nil,nil};
    for (NSUInteger step = 0; step <= words[3]-scene; ++step) {
        NSUInteger scale = step ? 1 : factor;
        id<MTLTexture> output = target;
        if (step < words[3]-scene) {
            if (scale > 1) output = [self texture:target.width*scale height:target.height*scale];
            else {
                if (!scratch[step%2]) scratch[step%2] = [self texture:target.width height:target.height];
                output = scratch[step%2];
            }
            if (!output) return NO;
        }
        MTLRenderPassDescriptor *pass = [MTLRenderPassDescriptor renderPassDescriptor];
        uint32_t c = step ? 0 : words[2];
        double a = (c>>24)/255.0;
        pass.colorAttachments[0].texture = output;
        pass.colorAttachments[0].loadAction = MTLLoadActionClear;
        pass.colorAttachments[0].storeAction = MTLStoreActionStore;
        pass.colorAttachments[0].clearColor = MTLClearColorMake((c&255)*a/255, ((c>>8)&255)*a/255, ((c>>16)&255)*a/255, a);
        BOOL withMeshes = !step && objects;
        if (withMeshes) {
            if (_depth.width!=output.width || _depth.height!=output.height) {
                MTLTextureDescriptor *d = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatDepth32Float
                    width:output.width height:output.height mipmapped:NO];
                d.storageMode = MTLStorageModePrivate;
                d.usage = MTLTextureUsageRenderTarget;
                _depth = [_device newTextureWithDescriptor:d];
            }
            if (!_depth || !_depthTest) return NO;
            pass.depthAttachment.texture = _depth;
            pass.depthAttachment.loadAction = MTLLoadActionClear;
            pass.depthAttachment.clearDepth = 1;
            pass.depthAttachment.storeAction = MTLStoreActionDontCare;
        }
        for (NSUInteger stage = withMeshes ? 0 : 1; stage <= 1; ++stage) {
            BOOL meshPass = stage == 0;
            if (!meshPass && !step && withMeshes && objects == scene) break;
            id<MTLRenderCommandEncoder> enc = [cb renderCommandEncoderWithDescriptor:pass];
            if (!enc) return NO;
            [enc setRenderPipelineState:meshPass ? (sources ? _customMesh : _mesh) : pipeline];
            float multiplier = scale;
            [enc setFragmentBytes:&multiplier length:4 atIndex:2];
            [enc setFragmentTexture:previous atIndex:0];
            if (records) {
                [enc setVertexBuffer:records offset:0 atIndex:0];
                [enc setFragmentBuffer:records offset:0 atIndex:0];
            } else {
                [enc setVertexBytes:words length:length*4 atIndex:0];
                [enc setFragmentBytes:words length:length*4 atIndex:0];
            }
            if (_texels) [enc setFragmentBuffer:_texels offset:0 atIndex:1];
            else [enc setFragmentBytes:words length:4 atIndex:1];
            if (meshPass) {
                static const NSUInteger vertices[] = {0,0,0,0,32*16*6,36,8*12,4*12,32*16*6,0,0,40*18};
                [enc setDepthStencilState:_depthTest];
                for (NSUInteger j=0;j<objects;j++) {
                    NSUInteger count = vertices[words[14+12*j]];
                    if (count) [enc drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:count instanceCount:1 baseInstance:j];
                }
            } else if (step) {
                [enc drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4 instanceCount:1 baseInstance:scene+step-1];
            } else if (objects < scene) {
                [enc drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4 instanceCount:scene-objects baseInstance:objects];
            }
            [enc endEncoding];
            pass.depthAttachment.texture = nil;
            pass.colorAttachments[0].loadAction = MTLLoadActionLoad;
        }
        previous = output;
    }
    return YES;
}
@end

// The preview keeps its texture alive until Blood UI has retained it.
@interface HemePreviewMetal : HemeMetal
@property(nonatomic, strong) id<MTLTexture> output;
@end
@implementation HemePreviewMetal
@end

uint64_t heme_metal_open(void) {
    return (uintptr_t)(__bridge_retained void *)[HemePreviewMetal new];
}
void heme_metal_close(uint64_t handle) {
    (void)CFBridgingRelease((void *)(uintptr_t)handle);
}
uint64_t heme_metal_render(uint64_t handle, const uint32_t *words, uint64_t n, const uint32_t *pixels, uint64_t count) {
    @autoreleasepool {
        HemePreviewMetal *renderer = (__bridge HemePreviewMetal *)(void *)(uintptr_t)handle;
        if (n < 4 || ![renderer upload:pixels count:count]) return 0;
        id<MTLTexture> target = [renderer texture:words[0] height:words[1]];
        if (![renderer draw:words length:n target:target drawable:nil]) return 0;
        renderer.output = [target newTextureViewWithPixelFormat:MTLPixelFormatBGRA8Unorm_sRGB];
        return (uintptr_t)(__bridge void *)renderer.output;
    }
}
