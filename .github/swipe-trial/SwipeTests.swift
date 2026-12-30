// The swipe from the left edge of the screen, which goes one page back. The
// flows cannot try it: Maestro's finger jumps, and iOS does not take it for one
// that comes from the edge. Here a finger is put down at the very edge and drawn
// across, as a person does it.
//
// run.cjs starts this after the flows, on their simulator, with the app that is
// on it: the project has no app of its own.
import XCTest

final class SwipeTests: XCTestCase {
  private let home = "Your renovation"

  // Before iOS 26 only a swipe from the edge goes back from a guide.
  @MainActor
  func testAGuideIsLeftFromTheEdge() {
    let app = start()
    let guide = "How to compare contractor estimates fairly"
    press(guide, in: app)
    XCTAssertTrue(app.navigationBars[guide].waitForExistence(timeout: 15), "the guide did not open")
    leave(guide, in: app)
  }

  // From iOS 26 on a swipe from anywhere on a page goes back, but not on the 3D
  // tour, where a finger turns the model.
  @MainActor
  func testTheTourIsLeftFromTheEdgeOnly() {
    let app = start()
    press("Try a 3D tour", in: app)
    XCTAssertTrue(app.navigationBars["3D tour"].waitForExistence(timeout: 15), "the tour did not open")
    draw(from: 0.3, to: 0.9, in: app)
    stays("3D tour", in: app, after: "a finger drawn across the model")
    leave("3D tour", in: app)
  }

  // Only in the trial: what a finger from the middle of a guide does, and what a
  // failure looks like in the log.
  @MainActor
  func testTrialFromTheMiddle() {
    let app = start()
    let guide = "How to compare contractor estimates fairly"
    press(guide, in: app)
    XCTAssertTrue(app.navigationBars[guide].waitForExistence(timeout: 15), "the guide did not open")
    draw(from: 0.3, to: 0.9, in: app)
    let left = app.navigationBars[home].waitForExistence(timeout: 5)
    XCTFail("made on purpose: a finger from the middle \(left ? "left" : "did not leave") the guide")
  }

  @MainActor
  private func start() -> XCUIApplication {
    continueAfterFailure = false
    let app = XCUIApplication(bundleIdentifier: "com.topbuilderhome.app")
    app.launch()
    XCTAssertTrue(app.navigationBars[home].waitForExistence(timeout: 60), "Home did not open")
    return app
  }

  // Scrolls down to the first link with `name` in its name and presses it.
  @MainActor
  private func press(_ name: String, in app: XCUIApplication) {
    let link = app.links.matching(NSPredicate(format: "label CONTAINS %@", name)).firstMatch
    XCTAssertTrue(link.waitForExistence(timeout: 15), "there is no \"\(name)\"")
    for _ in 0..<40 where !link.isHittable {
      app.swipeUp(velocity: .slow)
    }
    link.tap()
  }

  // Puts a finger down and draws it across, from and to a part of the screen's
  // width, and holds it still before it is lifted: so only how far it came
  // counts, and not how fast.
  @MainActor
  private func draw(from: CGFloat, to: CGFloat, in app: XCUIApplication) {
    let first = app.coordinate(withNormalizedOffset: CGVector(dx: from, dy: 0.6))
    let last = app.coordinate(withNormalizedOffset: CGVector(dx: to, dy: 0.6))
    first.press(forDuration: 0.1, thenDragTo: last, withVelocity: .slow, thenHoldForDuration: 0.5)
  }

  @MainActor
  private func stays(_ title: String, in app: XCUIApplication, after what: String) {
    // As long as a page that is left takes to slide away.
    XCTAssertFalse(app.navigationBars[title].waitForNonExistence(timeout: 3), "\(what) left \"\(title)\"")
  }

  // Given up a little way in, the swipe leaves the page open; drawn across the
  // screen, it goes back to Home.
  @MainActor
  private func leave(_ title: String, in app: XCUIApplication) {
    draw(from: 0, to: 0.25, in: app)
    stays(title, in: app, after: "a swipe from the edge that was given up")
    draw(from: 0, to: 0.9, in: app)
    XCTAssertTrue(app.navigationBars[home].waitForExistence(timeout: 10), "a swipe from the edge did not leave \"\(title)\"")
    XCTAssertFalse(app.navigationBars[title].exists, "\"\(title)\" is still there after a swipe from the edge")
  }
}
