#import <AppKit/AppKit.h>
extern uint64_t heme_metal_font(const uint8_t *,uint64_t,uint32_t *,uint64_t);
uint64_t heme_editor_files_font(uint32_t *atlas,uint64_t count,uint8_t *name,uint64_t capacity) {
    __block uint64_t length=0;
    void (^choose)(void)=^{
        NSOpenPanel *panel=[NSOpenPanel openPanel];
        panel.title=@"Import Font";
        panel.allowedFileTypes=@[@"ttf",@"otf"];
        panel.canChooseDirectories=NO;
        if ([panel runModal]!=NSModalResponseOK) return;
        NSData *label=[panel.URL.lastPathComponent.stringByDeletingPathExtension dataUsingEncoding:NSUTF8StringEncoding];
        NSData *path=[panel.URL.path dataUsingEncoding:NSUTF8StringEncoding];
        if (!label.length || label.length>capacity || !heme_metal_font(path.bytes,path.length,atlas,count)) { length=UINT64_MAX; return; }
        memcpy(name,label.bytes,label.length);
        length=label.length;
    };
    if (NSThread.isMainThread) choose(); else dispatch_sync(dispatch_get_main_queue(),choose);
    return length;
}
