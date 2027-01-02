// The swipe from the left edge of the screen, which goes one page back. The
// flows cannot try it: Maestro's finger jumps, and iOS does not take it for one
// that comes from the edge. Here a finger is put down at the very edge and drawn
// across, as a person does it.
//
// Every page left here is opened from Home. It is open as long as Home's bar, with the
// title "Your renovation", is not there. The other tests measure Home, Guides and Ask, for
// what the pictures of the flows do not tell.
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

  // From iOS 26 on a swipe from anywhere on a page goes back, but not on the 3D tour, where a
  // finger turns the model. On the words above the model nothing but the page's own option
  // holds iOS back from it (`fullScreenGestureEnabled` in src/nav/navigator.js). The page stays
  // where it is while a finger turns the model, and moves again however that one has ended.
  @MainActor
  func testTheTourIsLeftFromTheEdgeOnly() {
    let app = start()
    visit("Try a 3D tour", in: app)
    let words = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", "An example kitchen")).firstMatch
    XCTAssertTrue(words.waitForExistence(timeout: 15), "the tour does not say what it shows")
    // The notes come with the model. Without them an iPad's page is too short to be scrolled.
    let note = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "1, Wall removed")).firstMatch
    XCTAssertTrue(note.waitForExistence(timeout: 60), "the model does not come")
    let place = words.frame
    draw(from: 0.3, to: 0.9, in: app)
    stays(app, after: "a finger drawn across the model")
    XCTAssertEqual(words.frame, place, "the page moved with the finger that turned the model")
    draw(from: 0.3, to: 0.9, at: place.midY / app.frame.height, in: app)
    stays(app, after: "a finger drawn across the words above the model")
    giveUp(app)
    // At the side of the page: on the model the finger would turn that.
    let first = app.coordinate(withNormalizedOffset: CGVector(dx: 0.98, dy: 0.7))
    let last = app.coordinate(withNormalizedOffset: CGVector(dx: 0.98, dy: 0.55))
    first.press(forDuration: 0.1, thenDragTo: last, withVelocity: .slow, thenHoldForDuration: 0.5)
    XCTAssertLessThan(words.frame.minY, place.minY - 50, "the page does not move any more")
    leave(app)
  }

  // A page that is left while it stands at its very top has its large title again
  // once a swipe has gone back to it, and a small one once it is scrolled. For
  // that a list is begun: its row is on Home's first screen, on every phone. (All of Home
  // fits on an iPad held upright, and nothing scrolls there. On its side it does not.)
  @MainActor
  func testTheLargeTitleComesBack() throws {
    let app = start()
    defer { XCUIDevice.shared.orientation = .portrait }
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
    if app.frame.width > 700 {
      XCUIDevice.shared.orientation = .landscapeLeft
      sleep(2)
      XCTAssertEqual(title.frame.height, large.height, "on its side the large title is not there")
    }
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

  // Guides has its search in the bar, where a phone does what the web build does not. On an
  // iPhone the title goes while the search is open, on an iPad it stays. What it finds begins
  // right beneath the field, wherever the page was before. The page ends where the keyboard
  // begins, for whoever scrolls it without a finger. That one closes the keyboard, and so does
  // its Search key. And iOS corrects no word that is typed there, but makes a full stop of two
  // spaces.
  @MainActor
  func testTheSearchBeginsAtTheTop() throws {
    let app = start()
    continueAfterFailure = true // so that one run tells all that is wrong
    defer { XCUIDevice.shared.orientation = .portrait }
    let isPad = app.frame.width > 700
    let tab = app.buttons["tab-Guides"]
    tab.tap()
    let page = app.descendants(matching: .any)["screen-Guides"].firstMatch
    let field = app.searchFields.firstMatch
    let keyboard = app.keyboards.firstMatch
    let clear = app.buttons["Clear text"].firstMatch
    // A cross from iOS 26 on. An iPad has none: there nothing but the keyboard says that
    // somebody searches, as long as the field is empty.
    let cancel = app.navigationBars.buttons.matching(NSPredicate(format: "label IN {'Cancel', 'Close', 'close'}")).firstMatch
    let first = app.staticTexts["Start here"].firstMatch
    XCTAssertTrue(first.waitForExistence(timeout: 15), "Guides did not open")
    sleep(1) // here and below: until nothing moves any more
    var atFirst = first.frame
    // (An iPad on its side has the middle of its page behind the bar while the keyboard is open.)
    @MainActor func drag(_ distance: CGFloat, _ speed: XCUIGestureVelocity) {
      let finger = page.coordinate(withNormalizedOffset: CGVector(dx: 0.25, dy: 0.8))
      finger.press(forDuration: 0.1, thenDragTo: finger.withOffset(CGVector(dx: 0, dy: distance)), withVelocity: speed, thenHoldForDuration: speed == .slow ? 0.5 : 0)
    }
    @MainActor func turn(_ orientation: UIDeviceOrientation) {
      XCUIDevice.shared.orientation = orientation
      sleep(2)
      atFirst = first.frame
    }

    // A search without a word: an iPhone ends it with its button, an iPad by itself, once a
    // finger drags the page and so closes the keyboard. Pulled down, quickly or slowly, the
    // page is as it was after that, with its large title. Pushed up, it stays where the finger
    // left it, until the tab is pressed; but on an iPad held upright all of it fits, and it is
    // always at its top. (An iPad's keyboard has a key that closes it too. It is not pressed
    // here: after that a simulator shows no keyboard at all.)
    let ways: [(String, CGFloat, XCUIGestureVelocity)] = [("pulled down", 180, .fast), ("pulled down slowly", 180, .slow), ("pushed up", -150, .slow)]
    for onItsSide in isPad ? [false, true] : [false] {
      if onItsSide { turn(.landscapeLeft) }
      for (how, distance, speed) in isPad ? ways : Array(ways.prefix(1)) {
        let then = "\(onItsSide ? "on its side, " : "")after a search without a word, the page \(how),"
        field.tap()
        XCTAssertTrue(keyboard.waitForExistence(timeout: 5), "the field opens no keyboard")
        if isPad {
          sleep(1)
          XCTAssertEqual(first.frame, atFirst, "the page moves as the field is pressed")
        }
        drag(distance, speed)
        if cancel.exists { cancel.tap() }
        XCTAssertTrue(keyboard.waitForNonExistence(timeout: 5), "\(then) the keyboard stays")
        sleep(1)
        if onItsSide && distance < 0 {
          XCTAssertLessThan(first.frame.minY, atFirst.minY - 100, "\(then) it does not stay there")
        } else {
          // To the point only after the tab, as the app goes there by itself. Here iOS brings the
          // page to rest, and after a slow finger an iPad once did so a point too high.
          XCTAssertEqual(first.frame.minY, atFirst.minY, accuracy: 1, "\(then) it is not as it was")
        }
        tab.tap()
        sleep(1)
        XCTAssertEqual(first.frame, atFirst, "\(then) the tab does not go to its top")
      }
    }

    // From further down, for which an iPad still lies on its side.
    page.swipeUp()
    XCTAssertLessThan(first.frame.minY, atFirst.minY - 100, "the page does not scroll")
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

    drag(-150, .fast)
    XCTAssertTrue(keyboard.waitForNonExistence(timeout: 5), "the keyboard stays while the page is dragged")
    XCTAssertEqual(field.value as? String, "wall", "dragging the page changes what was typed")
    tab.tap()
    sleep(1)
    XCTAssertEqual(count.frame.minY, top, accuracy: 1, "the tab does not go to the top of what was found")
    clear.tap()
    XCTAssertTrue(first.waitForExistence(timeout: 5), "the field's own button does not clear the search")
    sleep(1)
    XCTAssertEqual(first.frame.minY, cancel.exists ? top : atFirst.minY, accuracy: 1, "without a word the page does not begin at its top")
    if isPad { turn(.portrait) }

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
    let question = app.textViews.firstMatch
    XCTAssertTrue(question.waitForExistence(timeout: 15), "Ask has no field")
    question.tap()
    XCTAssertTrue(keyboard.waitForExistence(timeout: 5), "Ask has no keyboard")
    pressKeys("teh ", of: keyboard)
    XCTAssertEqual((question.value as? String)?.lowercased(), "the ", "iOS corrects nothing in Ask either")
  }

  // Help has its search in the bar as well, but only ever a small title. What it finds begins
  // as far beneath the field as it does from the page's top, also where that was scrolled.
  @MainActor
  func testHelpsSearchBeginsAtTheTop() throws {
    let app = start()
    app.buttons["tab-Account"].tap()
    press(app.buttons["Help centre"].firstMatch, in: app)
    let page = app.descendants(matching: .any)["screen-Help"].firstMatch
    let field = app.searchFields.firstMatch
    let first = app.buttons["What is TopBuilder?"].firstMatch
    let found = app.buttons["What do you review?"].firstMatch
    let cancel = app.navigationBars.buttons.matching(NSPredicate(format: "label IN {'Cancel', 'Close', 'close'}")).firstMatch
    var gaps: [CGFloat] = []
    for scrolled in [false, true] {
      XCTAssertTrue(first.waitForExistence(timeout: 15), "Help does not show its questions")
      sleep(1) // here and below: until nothing moves any more
      if scrolled {
        page.swipeUp()
        sleep(1)
        XCTAssertLessThan(first.frame.minY, field.frame.maxY, "Help is not scrolled")
      }
      field.tap()
      field.typeText("insurance")
      XCTAssertTrue(first.waitForNonExistence(timeout: 5), "Help does not search")
      sleep(1)
      gaps.append(found.frame.minY - field.frame.maxY)
      if scrolled { try takePicture("help-found-from-below") }
      app.buttons["Clear text"].firstMatch.tap()
      if cancel.exists { cancel.tap() }
    }
    XCTAssertEqual(gaps[1], gaps[0], accuracy: 1, "what was found does not begin where it does from the top")
    XCTAssertLessThan(gaps[0], 100, "what was found does not begin beneath the field")
  }

  // An answer comes while the keyboard is still open, and so does the request that is put
  // together by questions, as the last of them is answered in writing. What stands under
  // either, a guide to read or the button that fills in the form, is pressed right then. The
  // keyboard may not lie over what opens, and back in Ask all is at rest: the keyboard is
  // closed, and the field stands on the tabs. (One that was left open iOS opens again there.)
  @MainActor
  func testWhatAskLeadsToIsFreeOfItsKeyboard() throws {
    let app = start()
    continueAfterFailure = true // so that one run tells all that is wrong
    let tab = app.buttons["tab-Ask"]
    let page = app.descendants(matching: .any)["screen-Ask"].firstMatch
    let field = app.textViews.firstMatch
    let keyboard = app.keyboards.firstMatch
    let key = keyboard.buttons.matching(NSPredicate(format: "label ==[c] 'send'")).firstMatch

    @MainActor func says(_ text: String) throws {
      if !keyboard.exists { field.tap() }
      try needs(keyboard.waitForExistence(timeout: 5), "the field opens no keyboard")
      field.typeText(text)
      key.tap()
    }
    // (Nothing is sent before the last question is there.)
    @MainActor func isAsked(_ question: String) throws {
      let words = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", question)).firstMatch
      try needs(words.waitForExistence(timeout: 15), "nobody asks \"\(question)\"")
    }
    @MainActor func presses(_ name: String) throws {
      let button = app.buttons[name].firstMatch
      try needs(button.waitForExistence(timeout: 15), "there is no \"\(name)\" to press")
      sleep(1) // here and below: until nothing moves any more
      button.tap()
    }
    @MainActor func isAtRest(_ after: String) throws {
      try needs(page.waitForExistence(timeout: 15), "\(after) Ask is not there again")
      sleep(2)
      XCTAssertFalse(keyboard.exists, "\(after) the keyboard is open again")
      XCTAssertEqual(tab.frame.minY - field.frame.maxY, 9, accuracy: 1, "\(after) the field does not stand on the tabs")
    }

    tab.tap()
    try needs(field.waitForExistence(timeout: 15), "Ask has no field")
    try says("How long does a kitchen take?")
    let link = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "Read: How long a kitchen remodel really takes")).firstMatch
    try needs(link.waitForExistence(timeout: 30), "the answer names no guide")
    sleep(1)
    link.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.3)).tap()
    try needs(page.waitForNonExistence(timeout: 15), "the guide does not open")
    XCTAssertTrue(keyboard.waitForNonExistence(timeout: 5), "Ask's keyboard lies over the guide")
    draw(from: 0, to: 0.9, in: app)
    try isAtRest("back from the guide")

    try presses("Help me describe my project")
    try presses("Kitchen")
    try isAsked("Where is the property?")
    try says("M4K")
    try presses("As soon as possible")
    try presses("$25,000 to $75,000")
    try isAsked("Tell me what you want changed")
    try says("New cabinets and a longer counter.")
    try presses("Use this request")
    let close = app.buttons["Close"].firstMatch
    try needs(close.waitForExistence(timeout: 15), "the form does not open")
    XCTAssertTrue(keyboard.waitForNonExistence(timeout: 5), "Ask's keyboard lies over the form")
    sleep(1)
    try takePicture("ask-request-form")
    close.tap()
    try isAtRest("once the form is closed")
    try takePicture("ask-request")
  }

  // Where Ask's field stands, in its tab and in the request's sheet. No other check can tell:
  // the web build has no keyboard, and no picture shows the bar by which an iPhone is left.
  // Closed it stands on the tabs, or above that bar, and with the keyboard open right on that,
  // with the end of the conversation right above it. A finger that drags the conversation
  // closes the keyboard, and so does a tap on it. Who goes on with what was typed presses the
  // field behind it, and the next letter comes there, though the field moves up just then. What
  // was sent is gone from the field for good, also a word that iOS would rather have had
  // otherwise, and leaves it one line tall, in the other Ask too. On an iPad all that holds on
  // its side as well, where the sheet is narrower than the screen. What was measured stands in
  // the log, where this test is the last one.
  @MainActor
  func testWhereAsksFieldStands() throws {
    let app = start()
    let began = Date()
    continueAfterFailure = true // so that one run tells all that is wrong
    defer { XCUIDevice.shared.orientation = .portrait }
    var measured: [String] = []
    defer { for each in measured { XCTContext.runActivity(named: each) { _ in } } }
    let isPad = app.frame.width > 700
    let bar: CGFloat = isPad ? 20 : app.frame.height > 700 ? 34 : 0 // what iOS keeps free for it
    let tab = app.buttons["tab-Ask"]
    // (The page is no more than a frame here: what it holds lies beside it for XCTest.)
    let page = app.descendants(matching: .any)["screen-Ask"].firstMatch
    let field = app.textViews.firstMatch
    let keyboard = app.keyboards.firstMatch
    let key = keyboard.buttons.matching(NSPredicate(format: "label ==[c] 'send'")).firstMatch

    @MainActor func note(_ what: String) { measured.append("after \(Int(Date().timeIntervalSince(began))) s, \(what)") }

    // Between the field and what it stands on there are 9 points, its border one of them. The
    // keyboard's frame begins at its keys. What it proposes stands in a bar above them, 44
    // points high, or 55 on an iPad, and the field stands on that bar: nearer to the keys it
    // would go on beneath it. (A sheet in the middle, one that is narrower than the screen,
    // leaves 5 more, see SheetScreen.)
    let proposals: CGFloat = isPad ? 55 : 44
    @MainActor func stands(_ place: String, on foot: CGFloat) {
      sleep(1) // until nothing moves any more
      let typing = keyboard.exists
      let end = typing ? keyboard.frame.minY : foot
      let gap = end - field.frame.maxY
      note("\(place): \(gap) from the field at \(field.frame) to \(typing ? "the keys" : "its foot") at \(end), page \(page.frame), screen \(app.frame)")
      let more: CGFloat = page.frame.width < app.frame.width ? 5 : 0
      let between = typing ? proposals + more : 0
      XCTAssertEqual(gap, between + 9, accuracy: 1, "\(place) the field does not stand on \(typing ? "what the keyboard proposes" : "its foot")")
    }
    // Presses the field behind what is in it. (XCTest's own `tap()` leaves the caret before the
    // first letter.)
    @MainActor func opens(_ place: String) throws {
      field.coordinate(withNormalizedOffset: CGVector(dx: 1, dy: 1)).withOffset(CGVector(dx: -16, dy: -24)).tap()
      try needs(keyboard.waitForExistence(timeout: 5), "\(place) the field opens no keyboard")
    }

    tab.tap()
    try needs(field.waitForExistence(timeout: 15), "Ask has no field")
    stands("in the tab", on: tab.frame.minY)
    try opens("in the tab")
    stands("in the tab, typing", on: 0)
    XCTAssertLessThan(app.buttons["How do reviews work?"].firstMatch.frame.maxY, field.frame.minY - 23, "the last suggestion is not in sight")

    // A word by iOS's own keys, sent with the keyboard's key, and then with the button beside
    // the field. (That one is found by its place: both are called "Send".)
    let replies = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", "I could not find that in our guides"))
    for (before, way) in ["keyboard's key", "button"].enumerated() {
      pressKeys("teh", of: keyboard)
      if way == "button" {
        field.coordinate(withNormalizedOffset: CGVector(dx: 1, dy: 1)).withOffset(CGVector(dx: 30, dy: -24)).tap()
      } else {
        key.tap()
      }
      try needs(replies.element(boundBy: before).waitForExistence(timeout: 15), "nobody replies to what the \(way) sends")
      sleep(1)
      XCTAssertEqual(field.value as? String ?? "", "", "what the \(way) has sent is in the field again")
    }

    // It grows by the line, upwards, and the conversation makes room for it.
    field.typeText("How long does a kitchen take?")
    key.tap()
    let last = app.buttons["Help me describe my project"].firstMatch
    try needs(last.waitForExistence(timeout: 30), "the answer does not come")
    let line = field.frame.height
    let question = "And how long if the walls stay where they are, and only the cabinets, the counters and the sink are new?"
    field.typeText(question)
    stands("in the tab, with a long text", on: 0)
    XCTAssertGreaterThan(field.frame.height, line + 15, "it does not grow")
    let room = field.frame.minY - last.frame.maxY
    XCTAssertGreaterThanOrEqual(room, 24, "the end of the conversation is not in sight")
    if !isPad { XCTAssertLessThanOrEqual(room, 27, "there is a gap between it and the field") }
    let finger = page.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.25))
    finger.press(forDuration: 0.1, thenDragTo: finger.withOffset(CGVector(dx: 0, dy: 60)))
    try needs(keyboard.waitForNonExistence(timeout: 5), "the keyboard stays while the conversation is dragged")
    stands("in the tab, dragged", on: tab.frame.minY)

    app.buttons["tab-Home"].tap()
    let match = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Get matched")).firstMatch
    try needs(match.waitForExistence(timeout: 15), "Home does not open from Ask")
    press(match, in: app)
    // The link is a part of a text. XCTest may not take that for something one can press.
    let link = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "Ask the assistant")).firstMatch
    try needs(link.waitForExistence(timeout: 15), "the request has no way to Ask")
    for _ in 0 ..< 10 where link.frame.maxY > app.frame.maxY - 100 { app.swipeUp(velocity: .slow) }
    link.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    try needs(page.waitForExistence(timeout: 15), "Ask does not open in the sheet")
    sleep(1)
    XCTAssertEqual(field.value as? String, question, "what was typed in the tab is not in the sheet")
    stands("in the sheet", on: min(page.frame.maxY, app.frame.maxY - bar))
    try opens("in the sheet")
    stands("in the sheet, typing", on: 0)
    page.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: 6, dy: 60)).tap() // beside the messages
    try needs(keyboard.waitForNonExistence(timeout: 5), "the keyboard stays after a tap on the conversation")
    stands("in the sheet, tapped", on: min(page.frame.maxY, app.frame.maxY - bar))

    if isPad {
      XCUIDevice.shared.orientation = .landscapeLeft
      sleep(2)
      stands("in the sheet, on its side", on: min(page.frame.maxY, app.frame.maxY - bar))
      try takePicture("ask-sheet-on-its-side")
    }
    let again = isPad ? "in the sheet, on its side" : "in the sheet, once more"
    try opens(again)
    stands("\(again), typing", on: 0)
    if isPad { try takePicture("ask-sheet-on-its-side-typing") }
    field.typeText("x")
    XCTAssertEqual(field.value as? String, question + "x", "\(again) one goes on somewhere else")
    key.tap()
    stands("in the sheet, sent", on: 0)
    XCTAssertEqual(field.frame.height, line, accuracy: 1, "in the sheet the empty field is as tall as what was sent")
    app.buttons["Close"].firstMatch.tap()
    tab.tap()
    try needs(page.waitForExistence(timeout: 15), "Ask does not open from Home")
    stands("in the tab, after the sheet", on: tab.frame.minY)
    XCTAssertEqual(field.frame.height, line, accuracy: 1, "in the tab the empty field is as tall as what was sent in the sheet")
    if isPad {
      try opens("in the tab, on its side")
      stands("in the tab, on its side, typing", on: 0)
      try takePicture("ask-on-its-side-typing")
    }
  }

  // A trial for one run, and it goes again after that: what a page does in a search and after
  // it, in each of the ways of src/trial.js. It fails for nothing: trial.txt beside the pictures
  // says what was seen.
  @MainActor
  func testZTrial() throws {
    continueAfterFailure = true
    let folder = try XCTUnwrap(ProcessInfo.processInfo.environment["PICTURES"], "run.cjs has not said where")
    let app = XCUIApplication(bundleIdentifier: "com.topbuilderhome.app")
    defer { XCUIDevice.shared.orientation = .portrait }
    app.launch()
    XCTAssertTrue(app.navigationBars[home].waitForExistence(timeout: 60), "Home did not open")
    let isPad = app.frame.width > 700
    let field = app.searchFields.firstMatch
    let keyboard = app.keyboards.firstMatch
    let log = app.staticTexts["trial-log"].firstMatch
    let clear = app.buttons["Clear text"].firstMatch
    let cancel = app.navigationBars.buttons.matching(NSPredicate(format: "label IN {'Cancel', 'Close', 'close'}")).firstMatch
    let back = app.navigationBars.buttons.firstMatch
    var told = ""

    // Home's large title, once a page that was opened from it is left again: after a finger has
    // moved Home, or has not. (The list is begun by the test of the large title.)
    let large = app.navigationBars[home].staticTexts[home].firstMatch
    let heading = app.staticTexts["Your checklist"].firstMatch
    for how in ["untouched", "pulled", "pushed", "pulled by the button"] {
      app.launchArguments = ["-trial", "4"]
      app.launch()
      _ = large.waitForExistence(timeout: 60)
      sleep(2)
      let screen = app.descendants(matching: .any)["screen-Home"].firstMatch
      told += "\n\n== Home \(how): at first title \(large.frame), heading \(heading.frame.minY)"
      let finger = screen.coordinate(withNormalizedOffset: CGVector(dx: 0.02, dy: 0.5))
      if how.hasPrefix("pulled") { finger.press(forDuration: 0.1, thenDragTo: finger.withOffset(CGVector(dx: 0, dy: 150)), withVelocity: .slow, thenHoldForDuration: 0.3) }
      if how == "pushed" { finger.press(forDuration: 0.1, thenDragTo: finger.withOffset(CGVector(dx: 0, dy: -20)), withVelocity: .slow, thenHoldForDuration: 0.3) }
      sleep(3)
      told += "\n  then title \(large.frame), heading \(heading.frame.minY)"
      visit("Whole home checklist", in: app)
      sleep(1)
      if how.hasSuffix("button") { app.navigationBars.buttons.firstMatch.tap() } else { draw(from: 0, to: 0.9, in: app) }
      sleep(3)
      told += "\n  back title \(large.frame), heading \(heading.frame.minY)"
      try takePicture("trial-home-\(how.replacingOccurrences(of: " ", with: "-"))")
      if log.exists { told += "\n    \(log.label)" }
      app.buttons["tab-Home"].tap()
      sleep(1)
      told += "\n  tab title \(large.frame), heading \(heading.frame.minY)"
      try told.write(toFile: "\(folder)/trial.txt", atomically: true, encoding: .utf8)
    }

    let blocks: [(Int, String, Bool)] = isPad
      ? [(4, "Guides", false), (4, "Guides", true), (4, "Help", false), (4, "Help", true), (1, "Guides", false), (2, "Guides", false), (2, "Guides", true), (1, "Help", false)]
      : [(4, "Guides", false), (4, "Help", false), (1, "Help", false)]
    for (way, name, onItsSide) in blocks {
      let isGuides = name == "Guides"
      let page = app.descendants(matching: .any)["screen-\(name)"].firstMatch
      let first = isGuides ? app.staticTexts["Start here"].firstMatch : app.buttons["What is TopBuilder?"].firstMatch
      let tab = app.buttons["tab-Guides"]
      let title = app.navigationBars.staticTexts[isGuides ? "Guides" : "Help centre"].firstMatch
      let found = isGuides
        ? app.staticTexts.matching(NSPredicate(format: "label MATCHES %@", "[0-9]+ of 36 guides")).firstMatch
        : app.buttons["What do you review?"].firstMatch
      let block = "\(way)-\(name)-\(onItsSide ? "side" : "upright")"
      var atFirst = CGRect.zero
      var current = ""

      @MainActor func begin() {
        XCUIDevice.shared.orientation = onItsSide ? .landscapeLeft : .portrait
        app.launchArguments = ["-trial", "\(way)"]
        app.launch()
        _ = tab.waitForExistence(timeout: 60)
        if isGuides {
          tab.tap()
        } else {
          app.buttons["tab-Account"].tap()
          press(app.buttons["Help centre"].firstMatch, in: app)
        }
        _ = first.waitForExistence(timeout: 15)
        sleep(2)
      }
      @MainActor func see(_ what: String, _ picture: Bool = true) {
        sleep(1)
        let places = [("first", first), ("found", found), ("title", title), ("field", field)].map { name, one in
          one.exists ? "\(name) \(one.frame.minY)-\(one.frame.maxY)" : "no \(name)"
        }
        told += "\n  \(what): \(places.joined(separator: ", "))\(keyboard.exists ? ", keyboard \(keyboard.frame.minY)" : "")"
        if picture { try? takePicture("trial-\(block)-\(current)-\(what.replacingOccurrences(of: " ", with: "-"))") }
      }
      @MainActor func drag(_ distance: CGFloat, _ speed: XCUIGestureVelocity) {
        let finger = page.coordinate(withNormalizedOffset: CGVector(dx: 0.25, dy: 0.8))
        finger.press(forDuration: 0.1, thenDragTo: finger.withOffset(CGVector(dx: 0, dy: distance)), withVelocity: speed, thenHoldForDuration: speed == .slow ? 0.5 : 0)
      }
      @MainActor func enter(_ text: String) {
        field.tap()
        _ = keyboard.waitForExistence(timeout: 5)
        field.typeText(text)
      }
      @MainActor func pressTab(_ what: String) {
        if !isGuides { return }
        tab.tap()
        see(what)
      }

      begin()
      atFirst = first.frame
      told += "\n\n== \(block): at first \(atFirst), window \(app.frame), page \(page.frame)"
      let (short, long) = isGuides ? ("curbless", "wall") : ("insurance", "insurance")
      let cases: [(String, @MainActor () -> Void)] = [
        ("quick", {
          field.tap()
          see("open")
          drag(180, .fast)
          see("pulled")
          pressTab("tab")
        }),
        ("slow", {
          field.tap()
          _ = keyboard.waitForExistence(timeout: 5)
          drag(180, .slow)
          see("pulled")
          pressTab("tab")
        }),
        ("up", {
          field.tap()
          _ = keyboard.waitForExistence(timeout: 5)
          drag(-150, .slow)
          see("pushed")
          pressTab("tab")
        }),
        ("opened", {
          field.tap()
          _ = keyboard.waitForExistence(timeout: 5)
          if isGuides {
            app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "How to compare contractor")).firstMatch.tap()
            sleep(2)
            back.tap()
            sleep(1)
          } else {
            first.tap()
          }
          see("then")
          pressTab("tab")
        }),
        ("typed", {
          enter(short)
          see("found")
          clear.tap()
          see("cleared")
          drag(180, .fast)
          see("pulled", false)
          pressTab("tab")
        }),
        ("closed", {
          enter(long)
          drag(-150, .fast)
          see("dragged")
          clear.tap()
          see("cleared")
          pressTab("tab")
        }),
        ("below", {
          page.swipeUp()
          see("scrolled", false)
          enter(long)
          see("found")
          drag(-150, .fast)
          see("dragged", false)
          pressTab("tab found")
          clear.tap()
          see("cleared")
          pressTab("tab")
        }),
        ("below-short", {
          page.swipeUp()
          sleep(1)
          enter(short)
          see("found")
          clear.tap()
          see("cleared")
          drag(-60, .slow)
          see("dragged")
          pressTab("tab")
        }),
        ("below-empty", {
          page.swipeUp()
          sleep(1)
          field.tap()
          see("open")
          drag(60, .slow)
          see("dragged")
          pressTab("tab")
        }),
      ]
      for (what, work) in cases where isPad || ["quick", "typed", "below", "below-short"].contains(what) {
        current = what
        if keyboard.exists || cancel.exists || first.frame != atFirst { begin() }
        told += "\n \(block) \(what), from \(first.frame.minY)"
        work()
        if log.exists { told += "\n    \(log.label)" }
        if cancel.exists { cancel.tap() }
        sleep(1)
        try told.write(toFile: "\(folder)/trial.txt", atomically: true, encoding: .utf8)
      }
    }
  }

  // What a test cannot go on without ends it, if it is not there. Else it would try and wait
  // for minutes, until the time for all tests is up.
  private struct Stop: Error {}
  private func needs(_ there: Bool, _ otherwise: String, line: UInt = #line) throws {
    if there { return }
    XCTFail(otherwise, line: line)
    throw Stop()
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
  // width, at a part of its height, and holds it still before it is lifted: so
  // only how far it came counts, and not how fast.
  @MainActor
  private func draw(from: CGFloat, to: CGFloat, at height: CGFloat = 0.6, in app: XCUIApplication) {
    let first = app.coordinate(withNormalizedOffset: CGVector(dx: from, dy: height))
    let last = app.coordinate(withNormalizedOffset: CGVector(dx: to, dy: height))
    first.press(forDuration: 0.1, thenDragTo: last, withVelocity: .slow, thenHoldForDuration: 0.5)
  }

  @MainActor
  private func stays(_ app: XCUIApplication, after what: String) {
    // Longer than a page that is left takes to slide away.
    XCTAssertFalse(app.navigationBars[home].waitForExistence(timeout: 3), "\(what) went back to Home")
  }

  // A swipe from the edge that is given up a little way in leaves the page open. A
  // little way is 100 points, and no part of the width: from 205 points, a quarter of
  // it, an iPad goes back now and then, and from 300 always.
  @MainActor
  private func giveUp(_ app: XCUIApplication) {
    draw(from: 0, to: 100 / app.frame.width, in: app)
    stays(app, after: "a swipe from the edge that was given up")
  }

  // Given up, the swipe leaves the page open; drawn across the screen, it goes back to
  // Home.
  @MainActor
  private func leave(_ app: XCUIApplication) {
    giveUp(app)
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
