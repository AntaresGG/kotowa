"""N2 course, independent scoring and alternate-context retry in a browser."""
from urllib.parse import urljoin

from test_flashcard_focus import browser, pytestmark, site_url  # noqa: F401


def test_n2_learning_quiz_and_retry(browser, site_url):
    from playwright.sync_api import expect

    page = browser.new_page(locale="zh-CN", viewport={"width": 390, "height": 850})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(f"{site_url}n2/")
    page.get_by_role("link", name="N2 备考词汇").click()
    page.get_by_role("link", name="题型练习").click()
    page.locator('#n2-mode [data-mode="learn"]').click()
    expect(page.locator("#n2-count")).to_have_text("120 个项目")
    page.locator("#n2-topic").select_option("verbs")
    expect(page.locator("#n2-count")).to_have_text("24 个项目")
    page.locator("#n2-search").fill("崩す")
    expect(page.locator("#n2-detail h2")).to_have_text("崩す")
    reference = page.locator("#n2-detail").get_by_role("link", name="词条详情")
    assert page.request.get(urljoin(page.url, reference.get_attribute("href"))).ok

    daily_key = "openjlpt:fc:vocab:N2"
    page.evaluate("key => localStorage.setItem(key, '{\"sentinel\":{\"box\":2,\"due\":123}}')", daily_key)
    initial = page.evaluate("key => localStorage.getItem(key)", daily_key)
    page.locator("#n2-mark").click()
    expect(page.locator("#n2-studied")).to_have_text("已学 1 / 120 项")
    page.locator("#n2-focus").click()
    expect(page.locator("#n2-focus")).to_have_attribute("aria-pressed", "true")
    assert page.evaluate("JSON.parse(localStorage.getItem('kotowa:fc:focus:v1'))['vocab:N2']") == ["5eec3c9c1f"]

    page.locator('#n2-mode [data-mode="quiz"]').click()
    page.locator("#n2-type").select_option("reading")
    page.locator("#n2-start").click()
    expect(page.locator("#n2-question-title")).to_have_text("请选择标出词语的读音。")
    expect(page.locator("#n2-options button")).to_have_count(4)
    before = page.locator("#n2-options button").all_text_contents()
    prompt = page.locator("#n2-prompt").inner_text()
    catalog = page.request.get(f"{site_url}data/n2-preparation.json").json()
    questions = {q["id"]: q for unit in catalog["units"] for q in unit["questions"]}
    state = "() => JSON.parse(localStorage.getItem('kotowa:n2-preparation:v1'))"
    first_id = page.evaluate(state)["round"]["items"][0]["id"]
    page.locator("#n2-options").get_by_role("button", name=questions[first_id]["distractors"][0], exact=True).click()
    expect(page.locator("#n2-missed-count")).to_have_text("1")
    page.reload()
    expect(page.locator("#n2-feedback")).to_be_visible()
    assert before == page.locator("#n2-options button").all_text_contents()
    expect(page.locator("#n2-prompt")).to_have_text(prompt)
    page.locator("#n2-end").click()
    page.locator('#n2-mode [data-mode="missed"]').click()
    page.locator("#n2-start").click()
    expect(page.locator("#n2-question-count")).to_have_text("第 1 / 1 题")
    retry_id = page.evaluate(state)["round"]["items"][0]["id"]
    assert retry_id.split(":")[0] == first_id.split(":")[0]
    assert retry_id != first_id
    assert page.locator("#n2-prompt").inner_text() != prompt
    page.locator("#n2-options").get_by_role("button", name=questions[retry_id]["answer"], exact=True).click()
    page.locator("#n2-next").click()
    expect(page.locator("#n2-result-text")).to_have_text("本轮完成：答对 1 / 1 题。")
    expect(page.locator("#n2-missed-count")).to_have_text("0")
    assert page.evaluate("key => localStorage.getItem(key)", daily_key) == initial
    page.locator("#language-select").select_option("en")
    expect(page.locator("#n2-result-text")).to_have_text("Round complete: 1 / 1 correct.")
    page.locator("#theme-silver").click()
    expect(page.locator("#se-meter-left")).to_have_attribute("aria-valuetext", "1 / 120 studied")
    expect(page.locator("#se-meter-right")).to_have_attribute("aria-valuenow", "50")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    assert not errors, errors
    page.close()


def test_n2_filters_and_storage_failure(browser, site_url):
    from playwright.sync_api import expect

    page = browser.new_page(locale="en-US", viewport={"width": 320, "height": 800})
    page.add_init_script("Object.defineProperty(window, 'localStorage', {get() {throw new Error('Storage blocked')}})")
    page.goto(f"{site_url}n2/preparation/practice/")
    page.locator('#n2-mode [data-mode="learn"]').click()
    expect(page.locator("#n2-count")).to_have_text("120 items")
    page.locator("#n2-search").fill("きがあう")
    expect(page.locator("#n2-detail h2")).to_have_text("気が合う")
    expect(page.locator("#n2-focus")).to_have_count(0)
    page.locator("#n2-mark").click()
    expect(page.locator("#n2-studied")).to_have_text("1 / 120 studied")
    expect(page.locator("#n2-message")).to_contain_text("storage is unavailable")
    page.locator("#n2-search").fill("does not match any entry")
    expect(page.locator("#n2-detail")).to_have_text("No matching lesson items.")
    page.locator("#n2-search").fill("すっきり")
    expect(page.locator("#n2-detail h2")).to_have_text("すっきり")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    page.close()
