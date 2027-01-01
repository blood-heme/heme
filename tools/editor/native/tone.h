#import <AVFoundation/AVFoundation.h>
#include <stdatomic.h>
#include <math.h>

@interface HemeVoice : NSObject {
@public
    _Atomic(double) hz, gain;
    AVAudioSourceNode *source;
}
@end
@implementation HemeVoice
@end

// The audio thread reads only atomic controls and its own phase accumulator.
static void heme_voice(uint64_t index, double frequency, double level) {
    static AVAudioEngine *engine;
    static NSMutableDictionary<NSNumber *, HemeVoice *> *voices;
    static NSMutableSet<NSNumber *> *active;
    if (index == UINT64_MAX) {
        for (NSNumber *key in voices.allKeys) {
            if ([active containsObject:key]) continue;
            [engine detachNode:voices[key]->source];
            [voices removeObjectForKey:key];
        }
        [active removeAllObjects];
        if (engine.running && !voices.count) [engine stop];
        return;
    }
    if (!(frequency > 0 && level > 0)) return;
    if (!engine) {
        engine = [AVAudioEngine new];
        voices = [NSMutableDictionary new];
        active = [NSMutableSet new];
    }
    HemeVoice *voice = voices[@(index)];
    if (!voice) {
        voice = [HemeVoice new];
        AVAudioFormat *format = [engine.mainMixerNode outputFormatForBus:0];
        double rate = format.sampleRate;
        if (rate <= 0) return;
        __block double phase = 0;
        __unsafe_unretained HemeVoice *controls = voice;
        voice->source = [[AVAudioSourceNode alloc] initWithFormat:format renderBlock:^OSStatus(
            BOOL *silent, const AudioTimeStamp *stamp, AVAudioFrameCount count, AudioBufferList *out) {
            (void)stamp;
            *silent = NO;
            double step = 2*M_PI*atomic_load(&controls->hz)/rate;
            double scale = atomic_load(&controls->gain);
            for (unsigned i=0; i<count; i++) {
                float sample = sin(phase)*scale;
                for (unsigned c=0; c<out->mNumberBuffers; c++) ((float *)out->mBuffers[c].mData)[i] = sample;
                phase = fmod(phase + step, 2*M_PI);
            }
            return noErr;
        }];
        [engine attachNode:voice->source];
        [engine connect:voice->source to:engine.mainMixerNode format:format];
        voices[@(index)] = voice;
    }
    atomic_store(&voice->hz, fmin(20000, frequency));
    atomic_store(&voice->gain, fmin(1,level)*0.15);
    [active addObject:@(index)];
    if (!engine.running) [engine startAndReturnError:nil];
}

// Reuse players across overlapping one-shots. AVAudioEngine owns the audio clock.
@interface HemeEffect : NSObject
@property(nonatomic,strong) AVAudioPlayerNode *node;
@property(atomic) BOOL busy;
@end
@implementation HemeEffect
@end

static void heme_effect(const float *pcm,uint64_t length) {
    static AVAudioEngine *engine;
    static NSMutableArray<HemeEffect *> *pool;
    static AVAudioFormat *format;
    if (!length) {
        for (HemeEffect *player in pool) [player.node stop];
        [engine stop];
        pool = nil;
        engine = nil;
        return;
    }
    if (!pcm || length > 120000) return;
    if (!engine) {
        engine = [AVAudioEngine new];
        pool = [NSMutableArray array];
        format = [[AVAudioFormat alloc] initStandardFormatWithSampleRate:24000 channels:1];
    }
    HemeEffect *player = nil;
    for (HemeEffect *p in pool) if (!p.busy) { player = p; break; }
    if (!player) {
        player = [HemeEffect new];
        player.node = [AVAudioPlayerNode new];
        [engine attachNode:player.node];
        [engine connect:player.node to:engine.mainMixerNode format:format];
        [pool addObject:player];
    }
    if (!engine.running && ![engine startAndReturnError:NULL]) return;
    AVAudioPCMBuffer *buffer = [[AVAudioPCMBuffer alloc] initWithPCMFormat:format frameCapacity:(AVAudioFrameCount)length];
    if (!buffer) return;
    buffer.frameLength = (AVAudioFrameCount)length;
    memcpy(buffer.floatChannelData[0],pcm,length*sizeof(float));
    player.busy = YES;
    __weak HemeEffect *weakPlayer = player;
    [player.node scheduleBuffer:buffer completionCallbackType:AVAudioPlayerNodeCompletionDataPlayedBack
        completionHandler:^(AVAudioPlayerNodeCompletionCallbackType type) { (void)type; weakPlayer.busy = NO; }];
    if (!player.node.playing) [player.node play];
}
