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
    press(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Whole home, ")).firstMatch, in: app)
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
  // And iOS corrects no word that is typed there, but makes a full stop of two spaces.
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

    // A search without a word: an iPhone ends it with its button, an iPad as soon as the
    // keyboard is closed, by a finger that pulls the page down or by the key that it has for
    // that. The large title is back then, and the page where it was.
    let hide = keyboard.buttons.matching(NSPredicate(format: "label ==[c] 'hide keyboard'")).firstMatch
    for pulled in [true] { // the key is pressed in testZTrial only: see there
      let how = pulled ? "pulled down" : "not touched"
      field.tap()
      XCTAssertTrue(keyboard.waitForExistence(timeout: 5), "the field opens no keyboard")
      if pulled { page.swipeDown() } else if hide.exists { hide.tap() }
      if cancel.exists { cancel.tap() }
      XCTAssertTrue(keyboard.waitForNonExistence(timeout: 5), "the keyboard stays after a search without a word, the page \(how)")
      sleep(1)
      XCTAssertEqual(first.frame, atFirst, "after a search without a word, the page \(how), it is not as it was")
      tab.tap()
      sleep(1)
      XCTAssertEqual(first.frame, atFirst, "after a search without a word, the page \(how), the tab does not go to its top")
    }

    page.swipeUp()
    field.tap()
    field.typeText("wall")
    let count = app.staticTexts["9 of 36 guides"].firstMatch
    XCTAssertTrue(count.waitForExistence(timeout: 15), "nine guides have a wall")
    sleep(1)
    let top = count.frame.minY
    try takePicture("search-from-below")
    XCTAssertEqual(top - field.frame.maxY, 30, accuracy: 15, "what was found does not begin beneath the field")
    // The keyboard's frame begins at its keys. What it proposes stands in a bar above them.
    XCTAssertLessThanOrEqual(page.frame.maxY, keyboard.frame.minY + 1, "the page goes on beneath the keyboard")
    XCTAssertGreaterThanOrEqual(page.frame.maxY, keyboard.frame.minY - 60, "the page ends well above the keyboard")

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

    // In a field of the app's own iOS corrects a word once a space follows it. In the bar it
    // leaves each as it is, the two of the trade and even "teh". But of two quick spaces it
    // makes a full stop, which is no part of a word that is looked for.
    let search = keyboard.buttons.matching(NSPredicate(format: "label ==[c] 'search'")).firstMatch
    for (pressed, kept, found, dragged) in [
      ("curbless", "curbless", 1, true),
      ("curbless ", "curbless ", 1, false),
      ("waterproofing ", "waterproofing ", 1, false),
      ("teh ", "teh ", 0, false),
      ("curbless  ", "curbless. ", 1, false),
    ] {
      field.tap()
      XCTAssertTrue(search.waitForExistence(timeout: 5), "no Search key, only \(keyboard.buttons.allElementsBoundByIndex.map(\.label))")
      pressKeys(pressed, of: keyboard)
      if dragged { page.swipeUp() } else { search.tap() }
      XCTAssertTrue(keyboard.waitForNonExistence(timeout: 5), "the keyboard stays after \"\(pressed)\"")
      XCTAssertEqual(field.value as? String, kept, "\"\(pressed)\" has become something else")
      let outcome = found == 0 ? "No guides match that search." : "\(found) of 36 guides"
      XCTAssertTrue(app.staticTexts[outcome].firstMatch.waitForExistence(timeout: 5), "the page does not show what \"\(kept)\" finds")
      clear.tap()
    }
    if cancel.exists { cancel.tap() }
    sleep(1)
    XCTAssertEqual(first.frame, atFirst, "after the search the page is not as it was")
    page.swipeUp()
    tab.tap()
    sleep(1)
    XCTAssertEqual(first.frame, atFirst, "after the search the tab does not go to the top of the page")

    // That iOS does correct on this phone, or the words above would prove nothing.
    app.buttons["tab-Ask"].tap()
    let question = app.textFields.firstMatch
    XCTAssertTrue(question.waitForExistence(timeout: 15), "Ask has no field")
    question.tap()
    XCTAssertTrue(keyboard.waitForExistence(timeout: 5), "Ask has no keyboard")
    pressKeys("teh ", of: keyboard)
    XCTAssertEqual((question.value as? String)?.lowercased(), "the ", "iOS corrects nothing in Ask either")
  }

  // A trial for one run, on the iPad alone, and it goes again after that: in which way the
  // app best follows the end of a search in which nothing was typed (src/trial.js). It
  // fails for nothing: trial.txt beside the pictures says what was seen. It comes last,
  // as iPadOS keeps the keyboard off the screen for good some time after its own key has
  // put it away.
  @MainActor
  func testZTrial() throws {
    continueAfterFailure = true
    let folder = try XCTUnwrap(ProcessInfo.processInfo.environment["PICTURES"], "run.cjs has not said where")
    let app = XCUIApplication(bundleIdentifier: "com.topbuilderhome.app")
    let trials: [(Int, String)] = [
      (0, "key"), (4, "key"), (3, "key"), (5, "key"), (2, "key"), (1, "key"),
      (0, "pulled"), (4, "pulled"), (3, "pulled"), (5, "pulled"), (2, "pulled"),
      (0, "dragged"), (4, "dragged"), (3, "dragged"),
      (0, "opened"), (4, "opened"), (3, "opened"), (1, "opened"),
      (0, "blur"), (3, "blur"),
    ]
    var told = "Before: \(keyboardSettings())\n"
    for (way, how) in trials {
      app.launchArguments = ["-trial", "\(way)"]
      app.launch()
      let tab = app.buttons["tab-Guides"]
      if !tab.waitForExistence(timeout: 60) { continue }
      if app.frame.width < 700 { return }
      tab.tap()
      let page = app.descendants(matching: .any)["screen-Guides"].firstMatch
      let field = app.searchFields.firstMatch
      let first = app.staticTexts["Start here"].firstMatch
      let log = app.staticTexts["trial-log"].firstMatch
      if !first.waitForExistence(timeout: 15) || !field.exists { continue }
      sleep(1)
      told += "\(way) \(how): at first \(first.frame.minY), field \(field.frame.minY)"
      field.tap()
      sleep(2)
      told += "; open \(first.frame.minY), field \(field.frame.minY)"
      let hide = app.keyboards.buttons.matching(NSPredicate(format: "label ==[c] 'hide keyboard'")).firstMatch
      let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "How to compare contractor")).firstMatch
      let byKey = hide.exists && hide.isHittable
      if how == "pulled" {
        page.swipeDown()
      } else if how == "dragged" {
        let from = page.coordinate(withNormalizedOffset: CGVector(dx: 0.25, dy: 0.5))
        from.press(forDuration: 0.1, thenDragTo: from.withOffset(CGVector(dx: 0, dy: -150)), withVelocity: .slow, thenHoldForDuration: 0.5)
      } else if how == "opened" && row.exists {
        row.tap()
        sleep(2)
        let back = app.navigationBars.buttons.firstMatch
        if back.exists { back.tap() }
      } else if how == "key" && byKey {
        hide.tap()
      } else {
        told += " (closed by the app)"
        let blur = app.buttons["trial-blur"].firstMatch
        if blur.exists { blur.tap() }
      }
      sleep(2)
      try takePicture("trial-\(way)-\(how)")
      if first.exists && field.exists { told += "; then \(first.frame.minY), field \(field.frame.minY), \(app.keyboards.count) keyboards" }
      if log.exists { told += "\n    \(log.label)" }
      tab.tap()
      sleep(1)
      if first.exists && field.exists { told += "\n    the tab: \(first.frame.minY), field \(field.frame.minY)\n" }
      if how == "key" { told += "\(keyboardSettings())\n" }
      try told.write(toFile: "\(folder)/trial.txt", atomically: true, encoding: .utf8)
    }
  }

  // What the simulated iPad has stored about its keyboard: with which of it that could be
  // set back.
  private func keyboardSettings() -> String {
    let folder = (ProcessInfo.processInfo.environment["SIMULATOR_SHARED_RESOURCES_DIRECTORY"] ?? "") + "/Library/Preferences"
    let files = (try? FileManager.default.contentsOfDirectory(atPath: folder)) ?? []
    var all = "\(files.count) files"
    for name in files where name.contains("eyboard") || name == "com.apple.Preferences.plist" || name == "com.apple.UIKit.plist" {
      let settings = NSDictionary(contentsOfFile: folder + "/" + name)
      all += "\n    " + name + ": " + (settings?.description ?? "cannot be read").replacingOccurrences(of: "\n", with: " ")
    }
    return all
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

  // Presses iOS's own keys for a word and what follows it: nothing, a space or two quick
  // ones. (`typeText` presses none, and nothing it types is ever corrected.) Before the space
  // iOS has a moment to find what it would rather have. Where a sentence begins, a letter's
  // key has the capital's name, and the one for a space has a name on an iPhone only.
  @MainActor
  private func pressKeys(_ text: String, of keyboard: XCUIElement) {
    let word = text.prefix(while: { $0 != " " })
    for letter in word {
      let key = keyboard.keys[String(letter)]
      if key.exists { key.tap() } else { keyboard.keys[letter.uppercased()].tap() }
    }
    if word.count == text.count { return }
    sleep(1)
    let space = keyboard.keys["space"].exists ? keyboard.keys["space"] : keyboard.keys[" "]
    if text.count - word.count == 1 { space.tap() } else { space.doubleTap() }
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
