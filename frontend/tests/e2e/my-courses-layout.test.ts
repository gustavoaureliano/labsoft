import assert from "node:assert/strict";
import { test } from "node:test";
import { By, until } from "selenium-webdriver";
import { baseUrl, withBrowser } from "./browser.ts";

test("Meus Cursos organiza cards em três, duas ou uma coluna conforme o espaço", async () => {
  await withBrowser(async (driver) => {
    for (const [width, expectedColumns] of [[1600, 3], [1180, 2], [700, 1], [390, 1]]) {
      await driver.manage().window().setRect({ width, height: 900 });
      await driver.get(`${baseUrl}/meus-cursos`);
      const cards = await driver.wait(
        until.elementsLocated(By.css('section[aria-labelledby="in-progress-title"] article')),
        10000,
      );
      assert.ok(cards.length >= 2);
      const columns = await driver.executeScript<number>(
        "return getComputedStyle(document.querySelector('section[aria-labelledby=\"in-progress-title\"] div[class*=\"courseGrid\"]')).gridTemplateColumns.split(' ').length",
      );
      assert.equal(columns, expectedColumns, `Número de colunas com ${width}px`);
      assert.equal(await driver.executeScript<boolean>("return document.documentElement.scrollWidth > innerWidth"), false);
      for (const card of cards) {
        assert.equal((await card.findElements(By.css("h3 a"))).length, 1, "O card deve preservar o link do curso");
        assert.equal((await card.findElements(By.css("a a"))).length, 0, "Os links do curso e do professor devem ser independentes");
      }
    }

    await driver.manage().window().setRect({ width: 1180, height: 900 });
    await driver.get(`${baseUrl}/meus-cursos`);
    const toggle = await driver.wait(until.elementLocated(By.css('button[aria-label="Recolher menu"]')), 10000);
    await toggle.click();
    await driver.wait(async () => driver.executeScript<number>(
      "return getComputedStyle(document.querySelector('section[aria-labelledby=\"in-progress-title\"] div[class*=\"courseGrid\"]')).gridTemplateColumns.split(' ').length",
    ).then((columns) => columns === 3), 10000);
  });
});

test("Meus Cursos abre o perfil do professor sem trocar o destino do curso", async () => {
  await withBrowser(async (driver) => {
    await driver.get(`${baseUrl}/meus-cursos`);
    const card = await driver.wait(until.elementLocated(
      By.xpath('//section[@aria-labelledby="in-progress-title"]//article[.//h3[contains(., "Física para o ENEM: Mecânica")]]'),
    ), 10000);
    const course = await card.findElement(By.css("h3 a"));
    const teacher = await card.findElement(By.linkText("Prof. Fulano da Silva"));
    const courseHref = await course.getAttribute("href");
    const teacherHref = await teacher.getAttribute("href");
    assert.ok(courseHref && teacherHref);
    const courseDestination = new URL(courseHref);
    const teacherDestination = new URL(teacherHref);
    assert.match(courseDestination.pathname, /^\/(?:meus-cursos\/fisica-enem-mecanica|videoaula)$/);
    assert.match(teacherDestination.pathname, /^\/professores\/[0-9a-f-]{36}$/i);

    await teacher.click();
    await driver.wait(until.urlContains(teacherDestination.pathname), 10000);
    await driver.wait(until.elementLocated(By.css("h1#teacher-name")), 10000);
    assert.equal(await driver.findElement(By.css("h1#teacher-name")).getText(), "Prof. Fulano da Silva");
  }, "student");
});
