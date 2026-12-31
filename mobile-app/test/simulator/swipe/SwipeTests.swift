// The swipe from the left edge of the screen, which goes one page back. The
// flows cannot try it: Maestro's finger jumps, and iOS does not take it for one
// that comes from the edge. Here a finger is put down at the very edge and drawn
// across, as a person does it.
//
// Every page left here is opened from Home. It is open as long as Home's bar, with the
// title "Your renovation", is not there. The other tests measure Home and Guides, for what
// the pictures of the flows do not tell.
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
    // iOS leaves 16 points beside a large title in a narrow window, and 20 in a wide one
    // (pageMargin in src/theme.js).
    let heading = app.staticTexts["Your checklist"].firstMatch.frame
    XCTAssertEqual(heading.minX, title.frame.minX, accuracy: 1, "the page does not begin where its large title does")
    // XCTest lists a title twice, and the tab has the same name: a title begins where
    // the page's words do.
    let link = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "See all, Guides")).firstMatch.frame
    let titles = app.staticTexts.matching(NSPredicate(format: "label == %@", "Guides")).allElementsBoundByIndex.map(\.frame).filter { abs($0.minX - words.frame.minX) < 1 }
    XCTAssertFalse(titles.isEmpty, "the guides have no title")
    for one in titles {
      XCTAssertEqual(one.midY, link.midY, accuracy: 1, "\"See all\" does not stand level with its title")
    }
  }

  // Guides has its search in the bar, where a phone does what the web build does not. The
  // title goes while the search is open: what it finds begins right beneath the field,
  // wherever the page was before. The page ends where the keyboard begins, for whoever
  // scrolls it without a finger. That one closes the keyboard, and so does its Search key.
  // And iOS corrects what is typed there, which the app cannot switch off.
  @MainActor
  func testTheSearchBeginsAtTheTop() throws {
    let app = start()
    continueAfterFailure = true // so that one run tells all that is wrong
    let tab = app.buttons["tab-Guides"]
    tab.tap()
    let page = app.descendants(matching: .any)["screen-Guides"].firstMatch
    let field = app.searchFields.firstMatch
    let keyboard = app.keyboards.firstMatch
    let clear = app.buttons["Clear text"].firstMatch
    // A cross from iOS 26 on. An iPad has none: its search ends once the field is emptied
    // while the keyboard is closed, and then the title is back.
    let cancel = app.navigationBars.buttons.matching(NSPredicate(format: "label IN {'Cancel', 'Close', 'close'}")).firstMatch
    let first = app.staticTexts["Start here"].firstMatch
    XCTAssertTrue(first.waitForExistence(timeout: 15), "Guides did not open")
    sleep(1) // here and below: until nothing moves any more
    let atFirst = first.frame

    page.swipeUp()
    field.tap()
    field.typeText("wall")
    let count = app.staticTexts["9 of 36 guides"].firstMatch
    XCTAssertTrue(count.waitForExistence(timeout: 15), "nine guides have a wall")
    sleep(1)
    let top = count.frame.minY
    try takePicture("search-from-below")
    XCTAssertEqual(top - field.frame.maxY, 30, accuracy: 15, "what was found does not begin beneath the field")
    XCTAssertEqual(page.frame.maxY, keyboard.frame.minY, accuracy: 60, "the page does not end where the keyboard begins")

    page.swipeUp()
    XCTAssertTrue(keyboard.waitForNonExistence(timeout: 5), "the keyboard stays while the page is dragged")
    XCTAssertEqual(field.value as? String, "wall", "dragging the page changes what was typed")
    tab.tap()
    sleep(1)
    XCTAssertEqual(count.frame.minY, top, accuracy: 1, "the tab does not go to the top of what was found")
    clear.tap()
    XCTAssertTrue(first.waitForExistence(timeout: 5), "the field's own button does not clear the search")
    sleep(1)
    XCTAssertEqual(first.frame.minY, cancel.exists ? top : atFirst.minY, accuracy: 1, "without a word the page does not begin at its top")

    // iOS corrects a word that its own keys were pressed for (`typeText` presses none), at the
    // latest when the keyboard goes. The two words of the guides it has to leave as they are.
    // The last one shows that it does correct in this field, and that the page follows.
    let search = keyboard.buttons.matching(NSPredicate(format: "label ==[c] 'search'")).firstMatch
    for (pressed, kept, found, dragged) in [
      ("curbless", "curbless", 1, true),
      ("curbless", "curbless", 1, false),
      ("waterproofing", "waterproofing", 1, false),
      ("teh", "the", 35, false),
    ] {
      field.tap()
      XCTAssertTrue(search.waitForExistence(timeout: 5), "no Search key, only \(keyboard.buttons.allElementsBoundByIndex.map(\.label))")
      for letter in pressed { keyboard.keys[String(letter)].tap() }
      if dragged { page.swipeUp() } else { search.tap() }
      XCTAssertTrue(keyboard.waitForNonExistence(timeout: 5), "the keyboard stays after \(pressed)")
      XCTAssertEqual(field.value as? String, kept, "\(pressed) has become another word")
      XCTAssertTrue(app.staticTexts["\(found) of 36 guides"].firstMatch.waitForExistence(timeout: 5), "the page does not show what \(kept) finds")
      clear.tap()
    }
    if cancel.exists { cancel.tap() }
    sleep(1)
    XCTAssertEqual(first.frame, atFirst, "after the search the page is not as it was")
    page.swipeUp()
    tab.tap()
    sleep(1)
    XCTAssertEqual(first.frame, atFirst, "after the search the tab does not go to the top of the page")
  }

  // A trial, for one run: what iOS makes of words that are pressed on its keys, in its
  // search field and in a field of the app's own (Ask).
  @MainActor
  func testWhatIsCorrected() throws {
    let trial = ProcessInfo.processInfo.environment["TRIAL"] ?? "none"
    let words = "curbless waterproofing drywall ducting laneway washrooms countertop asbestos "
    let app = start()
    continueAfterFailure = true
    let keyboard = app.keyboards.firstMatch

    app.buttons["tab-Guides"].tap()
    let field = app.searchFields.firstMatch
    XCTAssertTrue(field.waitForExistence(timeout: 15), "Guides has no search field")
    let clear = app.buttons["Clear text"].firstMatch
    let search = keyboard.buttons.matching(NSPredicate(format: "label ==[c] 'search'")).firstMatch
    field.tap()
    let introduction = app.buttons["Continue"].firstMatch
    if introduction.waitForExistence(timeout: 3) { introduction.tap() }
    sleep(1)
    pressKeys("teh", of: keyboard)
    sleep(1)
    try takePicture("trial-\(trial)-search")
    tell(trial, "search, teh", field)
    pressKeys(" ", of: keyboard)
    tell(trial, "search, teh and a space", field)
    pressKeys(words, of: keyboard)
    tell(trial, "search, the words", field)
    try takePicture("trial-\(trial)-search-words")
    if clear.exists { clear.tap() }
    sleep(1)
    if !keyboard.exists { field.tap() }
    pressKeys("curbless", of: keyboard)
    let space = keyboard.keys["space"].exists ? keyboard.keys["space"] : keyboard.keys[" "]
    if space.exists { space.doubleTap() }
    tell(trial, "search, curbless and two quick spaces", field)
    try takePicture("trial-\(trial)-search-stop")
    if clear.exists { clear.tap() }
    sleep(1)
    if !keyboard.exists { field.tap() }
    pressKeys("landlord", of: keyboard)
    let more = keyboard.keys["more"].firstMatch
    if more.exists { more.tap() } else { print("TRIAL \(trial) | no key for the numbers: \(keyboard.keys.allElementsBoundByIndex.map(\.label)) \(keyboard.buttons.allElementsBoundByIndex.map(\.label))") }
    sleep(1)
    let apostrophe = ["'", "\u{2019}", "apostrophe"].map { keyboard.keys[$0].firstMatch }.first { $0.exists }
    if let apostrophe { apostrophe.tap() } else { print("TRIAL \(trial) | no apostrophe: \(keyboard.keys.allElementsBoundByIndex.map(\.label))") }
    sleep(1)
    if !keyboard.keys["s"].exists && more.exists { more.tap() }
    pressKeys("s", of: keyboard)
    tell(trial, "search, landlord's by its keys", field)
    if clear.exists { clear.tap() }
    sleep(1)
    if !keyboard.exists { field.tap() }
    field.typeText("landlord's")
    tell(trial, "search, landlord's handed over", field)
    if clear.exists { clear.tap() }
    for word in ["teh", "kitchne", "curbless", "waterproofing"] {
      sleep(1)
      if !keyboard.exists { field.tap() }
      sleep(1)
      pressKeys(word, of: keyboard)
      sleep(1)
      if search.exists { search.tap() }
      sleep(1)
      tell(trial, "search, \(word) and its key", field)
      if clear.exists { clear.tap() }
    }

    sleep(1)
    if keyboard.exists && search.exists { search.tap() }
    sleep(1)
    app.buttons["tab-Ask"].tap()
    let question = app.textFields.firstMatch
    XCTAssertTrue(question.waitForExistence(timeout: 15), "Ask has no field")
    question.tap()
    sleep(1)
    pressKeys("teh", of: keyboard)
    sleep(1)
    try takePicture("trial-\(trial)-ask")
    pressKeys(" ", of: keyboard)
    tell(trial, "Ask, teh and a space", question)
    pressKeys(words, of: keyboard)
    tell(trial, "Ask, the words", question)
    question.typeText("teh kitchne landlord's ")
    tell(trial, "Ask, teh kitchne landlord's handed over", question)
  }

  @MainActor
  private func tell(_ trial: String, _ what: String, _ field: XCUIElement) {
    print("TRIAL \(trial) | \(what): [\(field.value ?? "nothing")]")
  }

  // The key for a space has a name on an iPhone only.
  @MainActor
  private func pressKeys(_ text: String, of keyboard: XCUIElement) {
    for letter in text {
      let names = letter == " " ? ["space", " "] : [String(letter), letter.uppercased()]
      if let key = names.map({ keyboard.keys[$0] }).first(where: { $0.exists }) { key.tap() } else { print("TRIAL | no key \(names)") }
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
  // screen, it goes back to Home. A little way is 100 points, and no part of the
  // width: from 205 points, a quarter of it, an iPad goes back now and then, and
  // from 300 always.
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
