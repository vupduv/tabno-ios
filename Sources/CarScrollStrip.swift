import UIKit

/// In a CarPlay window iOS lays a strip with two arrows over the right edge of every scroll view.
/// It takes all touches there (about 65 of 380 pt on the test car) and turns them into page
/// scrolls, so the page's own buttons under it are dead. Dragging scrolls just as well: the strip
/// stays, but shows nothing and lets touches through.
///
/// The class is private to UIKit; the web view makes a scroll view for each scrolling part of the
/// page, so this changes the class rather than look for its views.
@MainActor
enum CarScrollStrip {
    static func disable() {
        guard let strip: AnyClass = NSClassFromString("_UIStaticScrollBar") else {
            CarLog.add("Không thấy lớp dải cuộn của CarPlay")
            return
        }
        let hitTest: @convention(block) (UIView, CGPoint, UIEvent?) -> UIView? = { _, _, _ in nil }
        replace(#selector(UIView.hitTest(_:with:)), in: strip, with: hitTest)
        // An empty mask holds whatever UIKit later does to the strip's alpha or isHidden.
        let didMoveToWindow: @convention(block) (UIView) -> Void = { $0.layer.mask = CALayer() }
        replace(#selector(UIView.didMoveToWindow), in: strip, with: didMoveToWindow)
    }

    private static func replace(_ selector: Selector, in target: AnyClass, with block: Any) {
        guard let method = class_getInstanceMethod(UIView.self, selector) else { return }
        class_replaceMethod(
            target, selector, imp_implementationWithBlock(block), method_getTypeEncoding(method))
    }
}
