// From the repo root: swiftc tools/editor/assets/icon.swift -o build/icon && build/icon
// Render the two paths of HEME's pixel mark at each native macOS icon size.
import AppKit

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let output = root.appendingPathComponent("build/HEME.iconset")
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
let space = CGColorSpace(name: CGColorSpace.sRGB)!
func rgb(_ value: Int, _ alpha: CGFloat = 1) -> CGColor {
    let channels = [16,8,0].map { CGFloat((value >> $0) & 255)/255 }
    return CGColor(colorSpace: space, components: channels + [alpha])!
}

func render(_ size: Int) -> Data {
    let scale = CGFloat(size)/1024
    let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8,
                        bytesPerRow: 4*size, space: space,
                        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.translateBy(x: 0, y: CGFloat(size))
    ctx.scaleBy(x: scale, y: -scale)
    func gradient(_ shape: CGPath, _ colors: [CGColor], from: CGPoint, to: CGPoint) {
        ctx.saveGState()
        ctx.addPath(shape)
        ctx.clip()
        let ramp = CGGradient(colorsSpace: space, colors: colors as CFArray, locations: nil)!
        ctx.drawLinearGradient(ramp, start: from, end: to,
                               options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
        ctx.restoreGState()
    }
    func tile(_ inset: CGFloat) -> CGPath {
        let edge = 100 + inset, end = 1024 - edge
        let r = 238 - inset, k = r * 0.69
        let p = CGMutablePath()
        p.move(to: CGPoint(x: edge+r, y: edge))
        for i in 0..<4 {
            let rotation = CGAffineTransform(translationX: 512,y: 512)
                .rotated(by: CGFloat(i) * .pi/2).translatedBy(x: -512,y: -512)
            p.addLine(to: CGPoint(x: end-r,y: edge).applying(rotation))
            p.addCurve(to: CGPoint(x: end,y: edge+r).applying(rotation),
                       control1: CGPoint(x: end-r+k,y: edge).applying(rotation),
                       control2: CGPoint(x: end,y: edge+r-k).applying(rotation))
        }
        p.closeSubpath()
        return p
    }
    let top = CGPoint(x: 390,y: 100), bottom = CGPoint(x: 580,y: 924)
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 0,height: -14*scale),blur: 22*scale,color: rgb(0,0.48))
    ctx.addPath(tile(0))
    ctx.setFillColor(rgb(0x0c0c10))
    ctx.fillPath()
    ctx.restoreGState()
    gradient(tile(0),[rgb(0x96959e),rgb(0x44434e),rgb(0x201e26),rgb(0x43414c)],from: top,to: bottom)
    gradient(tile(5),[rgb(0x393841),rgb(0x1d1c24),rgb(0x0e0d13)],from: top,to: bottom)
    let mark = CGMutablePath()
    let unit: CGFloat = size <= 32 ? 20 : 18
    func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
        CGPoint(x: ((512+(x-16)*unit)*scale).rounded()/scale,
                y: ((504+(y-16.5)*unit)*scale).rounded()/scale)
    }
    for path: [(CGFloat,CGFloat)] in [
        [(1,4),(9,4),(9,13),(14,13),(14,9),(19,9),(19,4),(26,4),(26,16),(21,16),(21,20),(16,20),(16,24),(9,24),(9,29),(1,29)],
        [(19,22),(24,22),(24,18),(31,18),(31,29),(19,29)]
    ] {
        mark.move(to: point(path[0].0,path[0].1))
        for (x,y) in path.dropFirst() { mark.addLine(to: point(x,y)) }
        mark.closeSubpath()
    }
    let start = point(8,4), finish = point(17,29)
    if size >= 64 {
        ctx.saveGState()
        ctx.translateBy(x: 0,y: 14)
        ctx.setShadow(offset: CGSize(width: 0,height: -11*scale),blur: 22*scale,color: rgb(0,0.7))
        ctx.setFillColor(rgb(0x9a152a))
        ctx.addPath(mark)
        ctx.fillPath()
        ctx.restoreGState()
    }
    gradient(mark,[rgb(0xff9270),rgb(0xff5346),rgb(0xff273d)],from: start,to: finish)
    if size >= 128 {
        ctx.addPath(mark)
        ctx.clip()
        ctx.addPath(mark)
        ctx.setLineWidth(7)
        ctx.setStrokeColor(rgb(0xffecd8,0.42))
        ctx.strokePath()
    }
    return NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png,properties: [:])!
}
for points in [16,32,128,256,512] {
    for density in 1...2 {
        let suffix = density == 2 ? "@2x" : ""
        let name = "icon_\(points)x\(points)\(suffix).png"
        try render(points*density).write(to: output.appendingPathComponent(name))
    }
}
let convert = Process()
convert.executableURL = URL(fileURLWithPath: "/usr/bin/iconutil")
convert.arguments = ["-c","icns",output.path,"-o","tools/editor/assets/HEME.icns"]
try convert.run()
convert.waitUntilExit()
exit(convert.terminationStatus)
