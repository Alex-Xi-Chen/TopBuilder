// The swipe from the left edge of the screen, which goes one page back. The
// flows cannot try it: Maestro's finger jumps, and iOS does not take it for one
// that comes from the edge. Here a finger is put down at the very edge and drawn
// across, as a person does it.
//
// Every page here is opened from Home. It is open as long as Home's bar, with the
// title "Your renovation", is not there. The last test measures Home itself.
//
// run.cjs starts this after the flows, on their simulator, with the app that is
// on it: the project has no app of its own. Nothing is stored in the app at
// first, but what one test stores the next one finds.
import XCTest

final class SwipeTests: XCTestCase {
  private let home = "Your renovation"

  // Before iOS 26 only a swipe from the edge goes back from a guide.
  @MainActor
  func testAGuideIsLeftFromTheEdge() {
    let app = start()
    visit("How to compare contractor estimates fairly", in: app)
    leave(app)
  }

  // From iOS 26 on a swipe from anywhere on a page goes back, but not on the 3D
  // tour, where a finger turns the model.
  @MainActor
  func testTheTourIsLeftFromTheEdgeOnly() {
    let app = start()
    visit("Try a 3D tour", in: app)
    draw(from: 0.3, to: 0.9, in: app)
    stays(app, after: "a finger drawn across the model")
    leave(app)
  }

  // A page that is left while it stands at its very top has its large title again
  // once a swipe has gone back to it, and a small one once it is scrolled. For
  // that a list is begun: its row is on Home's first screen, on every phone.
  @MainActor
  func testTheLargeTitleComesBack() throws {
    let app = start()
    app.buttons["tab-Checklists"].tap()
    press(app.descendants(matching: .any)["Have wiring, plumbing, and structure assessed before finalizing scope"].firstMatch, in: app)
    app.buttons["tab-Home"].tap()
    let title = app.navigationBars[home].staticTexts[home].firstMatch
    XCTAssertTrue(title.waitForExistence(timeout: 15), "Home did not open again")
    let large = title.frame
    visit("Whole home checklist", in: app)
    leave(app)
    sleep(1) // until nothing moves any more
    try takePicture("home-back-by-finger")
    XCTAssertEqual(title.frame, large, "the large title is not as it was")
    app.swipeUp()
    XCTAssertLessThan(title.frame.height, large.height, "the title does not shrink")
  }

  // The browser check measures the pages in the web build, and a phone lays some of
  // them out by other rules. Twice that went wrong on Home, unseen until a person looked
  // at the pictures: the drawing stood in the room of one as wide as the page, and the
  // link beside a title ten points lower than the title. The drawing is there as long as
  // no list is begun. Xcode takes the tests by name, so this one is before that.
  @MainActor
  func testHomeIsLaidOutAsInTheWebBuild() {
    let app = start()
    let words = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", "TopBuilder helps you plan")).firstMatch
    XCTAssertTrue(words.waitForExistence(timeout: 15), "Home does not say what the app is for")
    // 250 points on every phone; it was 273 on the smallest one, and 569 on an iPad.
    let title = app.navigationBars[home].staticTexts[home].firstMatch
    XCTAssertLessThan(words.frame.minY - title.frame.maxY, 260, "the drawing takes more room than it has")
    // XCTest lists a title twice, and the tab has the same name: a title begins where
    // the page's words do.
    let link = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "See all")).firstMatch.frame
    let titles = app.staticTexts.matching(NSPredicate(format: "label == %@", "Guides")).allElementsBoundByIndex.map(\.frame).filter { abs($0.minX - words.frame.minX) < 1 }
    XCTAssertFalse(titles.isEmpty, "the guides have no title")
    for one in titles {
      XCTAssertEqual(one.midY, link.midY, accuracy: 1, "\"See all\" does not stand level with its title")
    }
  }

  // A trial for one run, out again with the next push. On an iPad a pull that was given up
  // now and then goes back to Home all the same: does that hang on how far the finger came,
  // or on how long it stood still? One line for each kind of pull, a letter for each pull:
  // "-" stayed, "B" went back. The log has only the last lines of a test, so they come last.
  @MainActor
  func testTrialOfThePull() {
    let app = start()
    guard app.frame.width > 500 else { return }
    let pulls: [(points: CGFloat, hold: TimeInterval)] = [(205, 0.5), (205, 1), (100, 0.5), (100, 1), (150, 0.5), (300, 0.5)]
    var lines: [String] = []
    for page in ["Whole home checklist", "Try a 3D tour"] {
      var seen = pulls.map { _ in "" }
      for _ in 1...10 {
        for (index, pull) in pulls.enumerated() {
          if app.navigationBars[home].exists { visit(page, in: app) }
          let edge = app.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.6))
          let end = edge.withOffset(CGVector(dx: pull.points, dy: 0))
          edge.press(forDuration: 0.1, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: pull.hold)
          usleep(400_000)
          seen[index] += app.navigationBars[home].exists ? "B" : "-"
        }
      }
      for (index, pull) in pulls.enumerated() {
        lines.append("TRIAL \(page), \(Int(pull.points)) points, held \(pull.hold) s: \(seen[index])")
      }
      if !app.navigationBars[home].exists { draw(from: 0, to: 0.9, in: app) }
      _ = app.navigationBars[home].waitForExistence(timeout: 10)
    }
    for line in lines {
      XCTContext.runActivity(named: line) { _ in }
    }
  }

  @MainActor
  private func start() -> XCUIApplication {
    continueAfterFailure = false
    let app = XCUIApplication(bundleIdentifier: "com.topbuilderhome.app")
    app.launch()
    XCTAssertTrue(app.navigationBars[home].waitForExistence(timeout: 60), "Home did not open")
    return app
  }

  // Opens a page with the first row or card on Home that has `name` in its name.
  @MainActor
  private func visit(_ name: String, in app: XCUIApplication) {
    press(app.buttons.matching(NSPredicate(format: "label CONTAINS %@", name)).firstMatch, in: app)
    XCTAssertTrue(app.navigationBars[home].waitForNonExistence(timeout: 15), "\"\(name)\" did not open")
  }

  // Scrolls down to `thing` if it is not to be seen, and presses it.
  @MainActor
  private func press(_ thing: XCUIElement, in app: XCUIApplication) {
    XCTAssertTrue(thing.waitForExistence(timeout: 15), "there is no \(thing)")
    var swipes = 0
    while !thing.isHittable && swipes < 40 {
      app.swipeUp(velocity: .slow)
      swipes += 1
    }
    thing.tap()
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
    draw(from: 0, to: 100 / app.frame.width, in: app)
    stays(app, after: "a swipe from the edge that was given up")
    draw(from: 0, to: 0.9, in: app)
    XCTAssertTrue(app.navigationBars[home].waitForExistence(timeout: 10), "a swipe from the edge did not go back to Home")
  }

  // Beside the pictures of the flows, under a name that none of them has.
  @MainActor
  private func takePicture(_ name: String) throws {
    let folder = try XCTUnwrap(ProcessInfo.processInfo.environment["PICTURES"], "run.cjs has not said where")
    try XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(folder)/\(name).png"))
  }
}
