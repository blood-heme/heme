// Compile both raster stages from one library. Only rebuild on source changes.
- (id<MTLRenderPipelineState>)customPipeline:(NSDictionary<NSNumber *, NSData *> *)sources {
    if ([_sources isEqual:sources]) return _custom;
    NSMutableString *functions = [NSMutableString new];
    NSMutableString *calls = [NSMutableString new];
    NSMutableString *vertices = [NSMutableString new];
    NSMutableString *mesh = [NSMutableString new];
    NSMutableString *projection = [NSMutableString new];
    for (NSNumber *key in sources) {
        NSString *source = [[NSString alloc] initWithData:sources[key] encoding:NSUTF8StringEncoding];
        if (!source) return nil;
        NSDictionary *program = hemeNaga(source);
        if (!program[@"metal"]) { NSLog(@"WGSL: %@", program[@"error"]); return nil; }
        [functions appendFormat:@"namespace heme%@ {\n%@\n}\n",key,[[program[@"metal"] stringByReplacingOccurrencesOfString:@"#include <metal_stdlib>" withString:@""] stringByReplacingOccurrencesOfString:@"#include <simd/simd.h>" withString:@""]];
        NSMutableString *args = [NSMutableString new];
        unsigned offset = 0;
        for (NSDictionary *input in program[@"inputs"]) {
            unsigned width = [input[@"width"] unsignedIntValue];
            [args appendString:@","];
            if (width > 1) [args appendFormat:@"float%u(",width];
            for (unsigned i=0;i<width;i++)
                [args appendFormat:@"%@as_type<float>(p[%u])",i ? @"," : @"",2+offset++];
            if (width > 1) [args appendString:@")"];
        }
        if ([program[@"web"] containsString:@"fn deform("]) {
            [vertices appendFormat:@"if(p[0]==%@u && p[1]==%uu) return heme%@::deform(position,corner%@);\n",key,offset,key,args];
        }
        if ([program[@"web"] containsString:@"fn meshVertex("]) {
            [mesh appendFormat:@"if(p[0]==%@u && p[1]==%uu) local = heme%@::meshVertex(geo.p,geo.n,geo.uv%@);\n",key,offset,key,args];
        }
        if ([program[@"web"] containsString:@"fn projectVertex("]) {
            [projection appendFormat:@"if(p[0]==%@u && p[1]==%uu) clip = heme%@::projectVertex(clip,geo.uv%@);\n",key,offset,key,args];
        }
        [calls appendFormat:@"if(p[0]==%@u && p[1]==%uu) return heme%@::shade(samples,color,uv%@);\n",key,offset,key,args];
    }
    NSString *source = [shader stringByReplacingOccurrencesOfString:@"HEME_CUSTOM_FUNCTIONS;" withString:functions];
    source = [source stringByReplacingOccurrencesOfString:@"HEME_CUSTOM_CALLS;" withString:calls];
    source = [source stringByReplacingOccurrencesOfString:@"HEME_VERTEX_CALLS;" withString:vertices];
    source = [source stringByReplacingOccurrencesOfString:@"HEME_MESH_CALLS;" withString:mesh];
    source = [source stringByReplacingOccurrencesOfString:@"HEME_PROJECT_CALLS;" withString:projection];
    id<MTLRenderPipelineState> result = [self pipeline:source custom:YES];
    if (result) { _custom = result; _sources = sources.copy; }
    return result;
}
