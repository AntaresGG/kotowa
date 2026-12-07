"""Complete N2 source coverage and self-testing through the normal browser route."""
from test_flashcard_focus import browser, pytestmark, site_url  # noqa: F401


def test_n2_source_navigation_and_dictionary_alignment(browser, site_url):
    from playwright.sync_api import expect

    page = browser.new_page(locale="zh-CN", viewport={"width": 320, "height": 850})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(f"{site_url}n2/vocab.html")
    page.get_by_role("link", name="N2 备考词汇").click()
    expect(page.locator("#guide-inventory")).to_have_text("覆盖资料 22 页的 851 条记录，共 842 个词形。")
    expect(page.locator("#guide-count")).to_have_text("第 1–36 项，共 842 项")
    page.locator("#guide-next").click()
    expect(page.locator("#guide-count")).to_have_text("第 37–72 项，共 842 项")
    page.locator("#guide-source-page").select_option("22")
    expect(page.locator("#guide-count")).to_have_text("第 1–30 项，共 30 项")
    page.locator("#guide-search").fill("気が使う")
    expect(page.locator("#guide-detail h2")).to_have_text("気を使う")
    expect(page.locator("#guide-detail")).to_contain_text("订正自 気が使う")
    page.locator("#guide-source-page").select_option("all")
    page.locator("#guide-search").fill("コード")
    expect(page.locator("#guide-detail")).to_contain_text("电源线")
    page.locator("#guide-search").fill("骨")
    expect(page.locator("#guide-detail")).to_contain_text("ほね")
    expect(page.locator("#guide-detail")).to_contain_text("こつ")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    page.locator("#guide-search").fill("すっきり")
    page.get_by_role("link", name="练习这个词的用法").click()
    expect(page.locator("#n2-detail h2")).to_have_text("すっきり")
    assert not errors, errors
    page.close()


def test_all_source_words_enter_self_test_and_misses_can_be_retried(browser, site_url):
    from playwright.sync_api import expect

    page = browser.new_page(locale="en-US", viewport={"width": 390, "height": 850})
    page.goto(f"{site_url}n2/preparation/")
    key = "kotowa:n2-guide:v1"
    page.locator("#guide-start").click()
    expect(page.locator("#guide-quiz-count")).to_have_text("Word 1 / 842")
    first = page.locator("#guide-prompt").inner_text()
    queue = page.evaluate("key => JSON.parse(localStorage.getItem(key)).round.queue", key)
    assert len(set(queue)) == 842
    page.locator("#guide-reveal").click()
    expect(page.locator("#guide-answer")).to_be_visible()
    page.reload()
    expect(page.locator("#guide-answer")).to_be_visible()
    expect(page.locator("#guide-prompt")).to_have_text(first)
    page.locator("#guide-miss").click()
    expect(page.locator("#guide-quiz-count")).to_have_text("Word 2 / 842")
    page.locator("#guide-exit").click()
    page.locator("#guide-resume").click()
    expect(page.locator("#guide-quiz-count")).to_have_text("Word 2 / 842")
    page.locator("#guide-exit").click()
    page.locator("#guide-retry").click()
    expect(page.locator("#guide-quiz-count")).to_have_text("Word 1 / 1")
    expect(page.locator("#guide-prompt")).to_have_text(first)
    page.locator("#guide-reveal").click()
    page.locator("#guide-known").click()
    expect(page.locator("#guide-missed")).to_have_text("0 words to review")
    expect(page.locator("#guide-studied")).to_have_text("1 / 842 studied")
    for other_key in ("openjlpt:fc:vocab:N2", "kotowa:n2-preparation:v1"):
        assert page.evaluate("key => localStorage.getItem(key)", other_key) is None
    page.close()
