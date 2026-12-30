// The swipe from the left edge of the screen, which goes one page back. The
// flows cannot try it: Maestro's finger jumps, and iOS does not take it for one
// that comes from the edge. Here a finger is put down at the very edge and drawn
// across, as a person does it.
//
// Every page here is opened from Home. It is open as long as Home's bar, with the
// title "Your renovation", is not there.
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
    press("How to compare contractor estimates fairly", in: app)
    leave(app)
  }

  // From iOS 26 on a swipe from anywhere on a page goes back, but not on the 3D
  // tour, where a finger turns the model.
  @MainActor
  func testTheTourIsLeftFromTheEdgeOnly() {
    let app = start()
    press("Try a 3D tour", in: app)
    draw(from: 0.3, to: 0.9, in: app)
    stays(app, after: "a finger drawn across the model")
    leave(app)
  }

  @MainActor
  private func start() -> XCUIApplication {
    continueAfterFailure = false
    let app = XCUIApplication(bundleIdentifier: "com.topbuilderhome.app")
    app.launch()
    XCTAssertTrue(app.navigationBars[home].waitForExistence(timeout: 60), "Home did not open")
    return app
  }

  // Scrolls Home down to the first link with `name` in its name and opens it.
  @MainActor
  private func press(_ name: String, in app: XCUIApplication) {
    let link = app.links.matching(NSPredicate(format: "label CONTAINS %@", name)).firstMatch
    XCTAssertTrue(link.waitForExistence(timeout: 15), "there is no \"\(name)\"")
    var swipes = 0
    while !link.isHittable && swipes < 40 {
      app.swipeUp(velocity: .slow)
      swipes += 1
    }
    link.tap()
    XCTAssertTrue(app.navigationBars[home].waitForNonExistence(timeout: 15), "\"\(name)\" did not open")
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
  private func stays(_ app: XCUIApplication, after what: String) {
    // Longer than a page that is left takes to slide away.
    XCTAssertFalse(app.navigationBars[home].waitForExistence(timeout: 3), "\(what) went back to Home")
  }

  // Given up a little way in, the swipe leaves the page open; drawn across the
  // screen, it goes back to Home.
  @MainActor
  private func leave(_ app: XCUIApplication) {
    draw(from: 0, to: 0.25, in: app)
    stays(app, after: "a swipe from the edge that was given up")
    draw(from: 0, to: 0.9, in: app)
    XCTAssertTrue(app.navigationBars[home].waitForExistence(timeout: 10), "a swipe from the edge did not go back to Home")
  }
}
