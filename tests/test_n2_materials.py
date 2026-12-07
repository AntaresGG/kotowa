"""Browser checks for the private, six-document N2 material build."""
from hashlib import sha256

import pytest

from test_flashcard_focus import browser, pytestmark, site_url  # noqa: F401


@pytest.fixture
def source_documents(browser, site_url):
    page = browser.new_page(locale="zh-CN", viewport={"width": 390, "height": 850})
    response = page.request.get(f"{site_url}data/n2-materials/index.json")
    if response.status == 404:
        page.close()
        pytest.skip("This static build has no private N2 materials bundle")
    assert response.ok
    yield page, response.json()["documents"]
    page.close()


def test_intensive_study_in_main_navigation(source_documents, site_url):
    from playwright.sync_api import expect

    page, _ = source_documents
    page.goto(site_url)
    navigation = page.locator(".site-header .nav")
    link = navigation.get_by_role("link", name="N2强化", exact=True)
    expect(link).to_have_count(1)
    assert navigation.locator("a").all_inner_texts()[3:6] == ["N2", "N2强化", "N1"]

    for theme in ("theme1", "theme2", "silver-era"):
        page.evaluate("theme => localStorage.setItem('kotowa:appearance', theme)", theme)
        page.reload()
        expect(page.locator("html")).to_have_attribute("data-appearance", theme)
        for width in (320, 1440):
            page.set_viewport_size({"width": width, "height": 850})
            page.evaluate("window.scrollTo(0, 0)")
            expect(link).to_be_in_viewport(ratio=1)
            expect(link).to_have_css("background-color", "rgb(180, 35, 49)")
            expect(link).to_have_css("color", "rgb(255, 255, 255)")

    link.click()
    expect(link).to_have_attribute("aria-current", "page")
    expect(link).to_have_css("background-color", "rgb(146, 27, 40)")
    expect(page.get_by_role("heading", name="N2强化", exact=True)).to_be_visible()
    page.locator("#language-select").select_option("en")
    expect(navigation.get_by_role("link", name="N2 Intensive Study")).to_have_attribute("aria-current", "page")


def test_full_source_inventory_and_original_pdfs(source_documents, site_url):
    from playwright.sync_api import expect

    page, manifest = source_documents
    assert [doc["pages"] for doc in manifest] == [22, 38, 9, 8, 3, 23]
    assert [doc["items"] for doc in manifest] == [851, 190, 665, 45, 50, 201]
    assert manifest[-1]["table_rows"] == 185
    for doc in manifest:
        base = f"{site_url}data/n2-materials/{doc['id']}/"
        pdf = page.request.get(f"{base}source.pdf")
        assert pdf.ok
        assert sha256(pdf.body()).hexdigest() == doc["sha256"]
        content = page.request.get(f"{base}document.json").json()
        pages = {number for entry in content["entries"] for number in range(entry["page"], entry["end_page"] + 1)}
        assert pages == set(range(1, doc["pages"] + 1))

    page.goto(f"{site_url}n2/")
    page.locator(".site-header .nav").get_by_role("link", name="N2强化").click()
    expect(page.locator(".materials-card")).to_have_count(6)
    expect(page.locator("#materials-total")).to_have_text("已学 0 / 2002 项")
    page.get_by_role("link", name="JLPT N2 敬语").click()
    page.locator("#materials-page").select_option("2")
    row = page.get_by_role("row").filter(has_text="借りる")
    expect(row).to_contain_text("お借しになる")
    expect(row).to_contain_text("おかしになる")
    assert page.locator("#materials-original").evaluate("link => link.href") == (
        f"{site_url}data/n2-materials/honorifics/source.pdf#page=2"
    )
    page.goto(f"{site_url}n2/materials/word-kanji/")
    page.locator("#materials-page").select_option("13")
    row = page.get_by_role("row").filter(has_text="報告する")
    expect(row).to_contain_text("ほうこくする")
    page.set_viewport_size({"width": 320, "height": 850})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


def test_material_progress_and_core_800_self_test(source_documents, site_url):
    from playwright.sync_api import expect

    page, _ = source_documents
    page.goto(f"{site_url}n2/materials/")
    page.get_by_role("link", name="N2核心800词汇").click()
    page.locator("#materials-page").select_option("22")
    expect(page.locator("#materials-position")).to_have_text("原文第 22 / 22 页")
    page.get_by_role("button", name="标记已学").first.click()
    expect(page.locator("#materials-studied")).to_have_text("已学 1 / 851 项")
    page.reload()
    expect(page.locator("#materials-page")).to_have_value("22")
    expect(page.get_by_role("button", name="✓ 已学")).to_have_count(1)
    page.get_by_role("navigation", name="当前位置").get_by_role("link", name="N2强化").click()
    expect(page.locator("#materials-total")).to_have_text("已学 1 / 2002 项")
    expect(page.locator("[data-material-progress=core-800]")).to_have_text("已学 1 / 851 项")
    expect(page.locator("[data-material-progress=grammar-190]")).to_have_text("已学 0 / 190 项")
    page.get_by_role("link", name="词汇自测").click()
    expect(page.locator("#guide-inventory")).to_contain_text("842")
    page.locator(".site-header .nav").get_by_role("link", name="N2强化").click()
    expect(page.locator("#materials-total")).to_have_text("已学 1 / 2002 项")


def test_reader_preserves_its_in_memory_marks_when_storage_cannot_write(source_documents, site_url):
    from playwright.sync_api import expect

    page, _ = source_documents
    page.add_init_script("Storage.prototype.setItem = () => { throw new Error('Storage blocked'); }")
    page.goto(f"{site_url}n2/materials/grammar-190/")
    for _ in range(2):
        page.get_by_role("button", name="标记已学").first.click()
    expect(page.locator("#materials-studied")).to_have_text("已学 2 / 190 项")
    expect(page.locator("#materials-message")).to_contain_text("浏览器存储不可用")
