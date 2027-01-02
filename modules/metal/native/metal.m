#import "metal.h"
#import "font.inc"
#import "naga.h"
NSDictionary *heme_metal_compile(NSString *source) { return hemeNaga(source); }

#define HEME_MSL(...) @#__VA_ARGS__
static NSString *const shader =
#include "sprites.inc"
;

typedef struct { float values[10]; } HemeNavigation;

@implementation HemeMetal {
    id<MTLCommandQueue> _queue;
    id<MTLRenderPipelineState> _pipeline, _mesh, _customMesh, _pickMesh, _customPick;
    id<MTLTexture> _points, _details;
    id<MTLCommandBuffer> _picked;
    double _pickScale, _pickScaleY;
    id<MTLDepthStencilState> _depthTest;
    id<MTLTexture> _depth;
    id<MTLBuffer> _texels;
    NSData *_source;
    id<MTLComputePipelineState> _store;
    id<MTLTexture> _dummy;
    NSDictionary *_sources;
    id<MTLRenderPipelineState> _custom;
}
- (HemeNavigation *)navigation { return NULL; }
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
    if (self.navigation) source = [@"#define HEME_PREVIEW 1\n" stringByAppendingString:source];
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
    desc.fragmentFunction = [lib newFunctionWithName:@"pickFS"];
    desc.colorAttachments[1].pixelFormat = MTLPixelFormatRGBA32Float;
    desc.colorAttachments[2].pixelFormat = MTLPixelFormatRGBA16Uint;
    id<MTLRenderPipelineState> pick = [_device newRenderPipelineStateWithDescriptor:desc error:&error];
    if (!pick) { NSLog(@"HEME picking: %@",error); return nil; }
    if (custom) _customPick = pick; else _pickMesh = pick;
    return result;
}
- (BOOL)pickX:(double)x y:(double)y result:(float *)out {
    if (!_picked || !isfinite(x) || !isfinite(y) || x<0 || y<0 ||
        x*_pickScale>=_points.width || y*_pickScaleY>=_points.height) return NO;
    [_picked waitUntilCompleted];
    if (_picked.status != MTLCommandBufferStatusCompleted) return NO;
    MTLRegion pixel = MTLRegionMake2D(x*_pickScale,y*_pickScaleY,1,1);
    uint16_t detail[4];
    [_points getBytes:out bytesPerRow:16 fromRegion:pixel mipmapLevel:0];
    [_details getBytes:detail bytesPerRow:8 fromRegion:pixel mipmapLevel:0];
    for (int i=0;i<4;i++) out[4+i]=detail[i]/65535.f;
    return YES;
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
            if (![self encode:words+i length:size target:image buffer:cb offscreen:YES]) return NO;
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
    _picked = nil;
    if (![self encode:words length:n target:target buffer:cb offscreen:NO]) return NO;
    if (drawable && self.completed) {
        void (^done)(double) = self.completed;
        [cb addCompletedHandler:^(id<MTLCommandBuffer> command) {
            if (command.status == MTLCommandBufferStatusCompleted)
                done(MAX(0,command.GPUEndTime-command.GPUStartTime)*1000);
        }];
    }
    if (drawable) [cb presentDrawable:drawable];
    [cb commit];
    if (drawable) return YES;
    [cb waitUntilCompleted];
    if (self.completed && cb.status == MTLCommandBufferStatusCompleted)
        self.completed(MAX(0,cb.GPUEndTime-cb.GPUStartTime)*1000);
    return cb.status == MTLCommandBufferStatusCompleted;
}

- (BOOL)encode:(const uint32_t *)words length:(NSUInteger)n
        target:(id<MTLTexture>)target buffer:(id<MTLCommandBuffer>)cb offscreen:(BOOL)offscreen {
    const HemeNavigation *nav = self.navigation;
    if (!target || n < 4 || !words[0] || !words[1]) return NO;
    NSUInteger used = 4 + (NSUInteger)words[3]*12;
    if (used > n) return NO;
    NSUInteger length = used, maskEnd = 0;
    BOOL picking = NO;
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
            if (s[10]!=9 && s[10]!=10 && (s[8]>>8)) picking=YES;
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
            if (picking) {
                if (_points.width!=output.width || _points.height!=output.height || !_details) {
                    MTLTextureDescriptor *p=[MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA32Float
                        width:output.width height:output.height mipmapped:NO];
                    p.usage=MTLTextureUsageRenderTarget;
                    p.storageMode=MTLStorageModeShared;
                    _points=[_device newTextureWithDescriptor:p];
                    p.pixelFormat=MTLPixelFormatRGBA16Uint;
                    _details=[_device newTextureWithDescriptor:p];
                }
                if (!_points || !_details) return NO;
                _picked=cb; _pickScale=(double)output.width/words[0]; _pickScaleY=(double)output.height/words[1];
                for (int k=1;k<=2;k++) {
                    pass.colorAttachments[k].texture=k==1 ? _points : _details;
                    pass.colorAttachments[k].loadAction=MTLLoadActionClear;
                    pass.colorAttachments[k].storeAction=MTLStoreActionStore;
                    pass.colorAttachments[k].clearColor=MTLClearColorMake(0,0,0,0);
                }
            }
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
            [enc setRenderPipelineState:meshPass ? (picking ? (sources ? _customPick : _pickMesh) : (sources ? _customMesh : _mesh)) : pipeline];
            if (nav) {
                static const HemeNavigation identity = {0};
                [enc setVertexBytes:(offscreen || step ? &identity : nav) length:sizeof(*nav) atIndex:1];
            }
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
            pass.colorAttachments[1].texture = nil;
            pass.colorAttachments[2].texture = nil;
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
@property(nonatomic) double width, height, gpu, previous, elapsed, fps;
@property(nonatomic) NSUInteger frames;
@end
@implementation HemePreviewMetal {
    HemeNavigation _navigation;
}
- (HemeNavigation *)navigation { return &_navigation; }
@end

// Stage pan (pixels), zoom, pivot, then cosine/sine pairs for yaw and pitch.
// A zero zoom bypasses navigation entirely, including for post and texture passes.
void heme_metal_navigation(uint64_t handle, const float *values, uint64_t count) {
    HemePreviewMetal *renderer = (__bridge HemePreviewMetal *)(void *)(uintptr_t)handle;
    HemeNavigation *nav = renderer.navigation;
    if (!nav) return;
    *nav = (HemeNavigation){0};
    if (count != 10 || !values || values[2] <= 0) return;
    for (int i=0;i<10;i++) if (!isfinite(values[i])) return;
    memcpy(nav->values, values, sizeof(nav->values));
}

uint64_t heme_metal_open(void) {
    return (uintptr_t)(__bridge_retained void *)[HemePreviewMetal new];
}
uint64_t heme_metal_pick(uint64_t handle,double x,double y,float *out,uint64_t count) {
    HemeMetal *renderer=(__bridge HemeMetal *)(void *)(uintptr_t)handle;
    return count==8 && [renderer pickX:x y:y result:out];
}
void heme_metal_close(uint64_t handle) {
    (void)CFBridgingRelease((void *)(uintptr_t)handle);
}
// Sample the last completed offscreen frame and configure the next one.
void heme_metal_preview(uint64_t handle, double width, double height, double *samples, uint64_t count) {
    HemePreviewMetal *r = (__bridge HemePreviewMetal *)(void *)(uintptr_t)handle;
    r.width = width;
    r.height = height;
    if (count != 5) {
        r.completed = nil;
        r.previous = r.frames = r.elapsed = r.fps = r.gpu = 0;
        return;
    }
    if (!r.completed) {
        __weak HemePreviewMetal *weak = r;
        r.completed = ^(double ms) { weak.gpu = ms; };
    }
    double now = CACurrentMediaTime(), dt = r.previous ? now-r.previous : 0;
    r.previous = now;
    if (dt > 0) {
        r.elapsed += dt;
        r.frames++;
        if (r.elapsed >= 0.5) {
            r.fps = r.frames/r.elapsed;
            r.elapsed = r.frames = 0;
        }
    }
    samples[0] = r.fps;
    samples[1] = dt*1000;
    samples[2] = r.gpu;
    samples[3] = r.output.width;
    samples[4] = r.output.height;
}
uint64_t heme_metal_render(uint64_t handle, const uint32_t *words, uint64_t n, const uint32_t *pixels, uint64_t count) {
    @autoreleasepool {
        HemePreviewMetal *renderer = (__bridge HemePreviewMetal *)(void *)(uintptr_t)handle;
        if (n < 4 || ![renderer upload:pixels count:count]) return 0;
        NSUInteger w = words[0], h = words[1];
        if (w && h && renderer.width > 0 && renderer.height > 0) {
            double ratio = MIN(16384.0/MAX(w,h),MIN(renderer.width/w,renderer.height/h));
            w = MAX(1,round(w*ratio));
            h = MAX(1,round(h*ratio));
        }
        id<MTLTexture> target = [renderer texture:w height:h];
        if (![renderer draw:words length:n target:target drawable:nil]) return 0;
        renderer.output = [target newTextureViewWithPixelFormat:MTLPixelFormatBGRA8Unorm_sRGB];
        return (uintptr_t)(__bridge void *)renderer.output;
    }
}
