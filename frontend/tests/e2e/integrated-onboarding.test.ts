import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { test } from "node:test";
import { By, Key, until, type WebDriver } from "selenium-webdriver";
import type { ApiCoursePreview, ApiCourseSummary } from "../../src/lib/api/types.ts";
import { baseUrl, withBrowser } from "./browser.ts";

const integrated = process.env.E2E_INTEGRATED === "true";
const adminEmail = process.env.E2E_ADMIN_EMAIL;
const wait = 15000;

async function click(driver: WebDriver, locator: By) {
  const element = await driver.wait(until.elementLocated(locator), wait);
  await driver.executeScript("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'})", element);
  await element.click();
}

function button(text: string) {
  return By.xpath(`//button[normalize-space()="${text}"]`);
}

async function notice(driver: WebDriver, text: RegExp) {
  await driver.wait(async () => {
    const messages = await driver.executeScript<string[]>(
      'return [...document.querySelectorAll(\'[role="status"]\')].map(item => item.innerText)',
    );
    return messages.some(message => text.test(message));
  }, wait, `Aguardando mensagem ${text}`);
}

async function signIn(driver: WebDriver, email: string, password: string, destination: string) {
  await driver.get(`${baseUrl}/login`);
  await driver.findElement(By.name("email")).sendKeys(email);
  await driver.findElement(By.name("password")).sendKeys(password);
  await click(driver, button("Entrar"));
  await driver.wait(until.urlIs(`${baseUrl}${destination}`), wait);
}

async function api<T>(driver: WebDriver, path: string): Promise<T> {
  const { status, data } = await driver.executeAsyncScript<{ status: number; data: T }>(
    `const [path, done] = arguments;
     fetch(path).then(async r => done({status: r.status, data: await r.json()}))
       .catch(() => done({status: 0}));`,
    path,
  );
  assert.equal(status, 200, path);
  return data;
}

test("aluno novo se cadastra, assiste a uma aula e encerra a sessão", { skip: !integrated }, async () => {
  const email = `aluno-qa-${randomUUID()}@example.com`;
  const password = "Aula-de-teste-123456";
  await withBrowser(async (driver) => {
    await driver.get(`${baseUrl}/cadastro`);
    await driver.findElement(By.name("name")).sendKeys("Aluno de ensaio");
    await driver.findElement(By.name("email")).sendKeys(email);
    const passwordField = await driver.findElement(By.name("password"));
    await passwordField.sendKeys("curta");
    await click(driver, button("Criar conta"));
    assert.equal(await driver.executeScript("return arguments[0].validity.tooShort", passwordField), true);
    await passwordField.sendKeys(Key.CONTROL, "a", Key.NULL, password);
    await click(driver, button("Criar conta"));
    await notice(driver, /Conta criada/);
    await click(driver, button("Criar conta"));
    await notice(driver, /já cadastrado/i);
    await signIn(driver, email, password, "/");

    const { items } = await api<{ items: ApiCourseSummary[] }>(driver, "/api/courses?size=100");
    const course = items.find((item) => item.access_type === "free" && item.lesson_count > 0);
    assert.ok(course, "O catálogo de teste precisa de um curso gratuito com aula e vídeo.");
    await driver.get(`${baseUrl}/cursos/${course.id}`);
    await click(driver, button("Adicionar aos meus cursos"));
    await driver.wait(until.urlIs(`${baseUrl}/meus-cursos/${course.id}`), wait);
    await click(driver, By.partialLinkText("Continuar na aula"));
    const video = await driver.wait(until.elementLocated(By.css("video")), wait);
    await driver.wait(async () => await driver.executeScript("return arguments[0].readyState >= 2", video), wait);
    await driver.executeScript("arguments[0].muted = true; return arguments[0].play()", video);
    await driver.wait(async () => await driver.executeScript("return arguments[0].currentTime > 0", video), wait);

    await click(driver, By.css('details[aria-label="Conta"] summary'));
    await click(driver, button("Sair"));
    await driver.wait(async () => (await driver.findElements(By.linkText("Criar conta"))).length > 0, wait);
    await driver.get(`${baseUrl}/meus-cursos`);
    await driver.wait(until.urlContains("/login"), wait);
  }, null);
});

test("editor integrado mantém um rascunho e preserva os dados de um curso publicado", { skip: !integrated }, async () => {
  const email = process.env.E2E_TEACHER_EMAIL;
  const password = process.env.E2E_TEACHER_PASSWORD;
  assert.ok(email && password, "Informe a conta de professor do ambiente descartável.");
  const title = `Rascunho de ensaio ${randomUUID()}`;

  await withBrowser(async (driver) => {
    await signIn(driver, email, password, "/professor/cursos");
    await driver.get(`${baseUrl}/professor/cursos/novo`);
    const titleField = await driver.wait(until.elementLocated(By.name("title")), wait);
    await titleField.sendKeys(title);
    await driver.findElement(By.name("subject")).sendKeys("Física");
    await driver.findElement(By.css('textarea[name="summary"]')).sendKeys("Um curso criado somente no ambiente descartável.");
    assert.equal((await driver.findElements(button("Publicar curso"))).length, 0);
    await click(driver, button("Salvar rascunho"));
    await driver.wait(until.urlMatches(/\/professor\/cursos\/[^/]+\/editar$/), wait);
    const draftUrl = await driver.getCurrentUrl();
    await driver.wait(until.elementLocated(By.linkText("Gerenciar aulas")), wait);
    for (let i = 0; i < 2; i++) {
      await click(driver, button("Publicar curso"));
      await notice(driver, /Adicione pelo menos uma aula/);
    }
    await click(driver, button("Salvar rascunho"));
    await driver.wait(until.urlContains("salvo=1"), wait);

    const { items } = await api<{ items: ApiCourseSummary[] }>(driver, "/api/teacher/courses/summary?size=100");
    const drafts = items.filter((item) => item.title === title);
    assert.equal(drafts.length, 1);
    assert.equal(drafts[0].status, "draft");
    await driver.get(draftUrl);
    await click(driver, By.linkText("Gerenciar aulas"));
    await click(driver, button("+ Adicionar aula"));
    await driver.wait(until.elementLocated(By.name("lesson-title")), wait);
    await driver.get(draftUrl);
    await click(driver, button("Publicar curso"));
    await driver.wait(until.urlContains("salvo=1"), wait);
    const { course: publishedDraft } = await api<ApiCoursePreview>(driver, `/api/courses/${drafts[0].id}/preview`);
    assert.equal(publishedDraft.status, "published");
    const published = items.find((item) => item.title === "Introdução à Física Quântica" && item.status === "published");
    assert.ok(published, "Prepare um curso publicado do professor.");
    const previewPath = `/api/courses/${published.id}/preview`;
    const { course: before } = await api<ApiCoursePreview>(driver, previewPath);
    assert.ok(before.area && before.area !== "Geral", "O curso publicado do seed deve ter uma área específica.");
    await driver.get(`${baseUrl}/professor/cursos/${before.id}/editar`);
    await click(driver, button("Salvar alterações"));
    await driver.wait(until.urlContains("salvo=1"), wait);

    const { course } = await api<ApiCoursePreview>(driver, previewPath);
    assert.equal(course.area, before.area);
    assert.equal(course.status, "published");
    assert.equal(course.published_at, before.published_at);
  }, null);
});

test("admin aprova a candidatura e a mesma conta passa a criar cursos", { skip: !integrated || !adminEmail }, async () => {
  const adminPassword = process.env.E2E_ADMIN_PASSWORD;
  assert.ok(adminEmail && adminPassword, "Informe a conta administrativa do ambiente descartável.");
  const name = `Docente de ensaio ${randomUUID()}`;
  const email = `docente-qa-${randomUUID()}@example.com`;
  const password = "Aula-de-teste-123456";
  const reason = "Documento conferido na avaliação de teste.";
  const statusUrl = `${baseUrl}/professor/solicitacao`;

  await withBrowser(async (candidate) => {
    await candidate.get(`${baseUrl}/cadastro`);
    await candidate.findElement(By.name("name")).sendKeys(name);
    await candidate.findElement(By.name("email")).sendKeys(email);
    await candidate.findElement(By.name("password")).sendKeys(password);
    await click(candidate, button("Criar conta"));
    await notice(candidate, /Conta criada/);
    await signIn(candidate, email, password, "/");
    const before = await api<{ id: string; role: string }>(candidate, "/api/v1/auth/me");
    assert.equal(before.role, "student");
    await candidate.get(`${baseUrl}/professor/cursos/novo`);
    await candidate.wait(until.urlIs(`${baseUrl}/`), wait);

    await candidate.get(statusUrl);
    const fullName = await candidate.wait(until.elementLocated(By.name("legal_name")), wait);
    await fullName.sendKeys(name);
    await candidate.findElement(By.name("expertise")).sendKeys("Física");
    await candidate.findElement(By.name("professional_summary")).sendKeys("Experiência docente em preparação para vestibulares.");
    await candidate.findElement(By.name("document")).sendKeys(resolve("public/teacher-kinematics.png"));
    await click(candidate, button("Enviar candidatura"));
    await notice(candidate, /aguardando análise/);

    await withBrowser(async (admin) => {
      await signIn(admin, adminEmail, adminPassword, "/admin/moderacao");
      const item = await admin.wait(until.elementLocated(By.xpath(`//li[.//strong[normalize-space()="${name}"]]`)), wait);
      await item.findElement(By.css("textarea")).sendKeys(reason);
      const approve = await item.findElement(By.xpath('.//button[normalize-space()="Aprovar candidatura"]'));
      await admin.executeScript("arguments[0].scrollIntoView({block:'center', behavior:'instant'})", approve);
      await approve.click();
      await admin.wait(until.stalenessOf(item), wait);
    }, null);

    await candidate.navigate().refresh();
    await candidate.wait(until.urlIs(`${baseUrl}/login`), wait);
    await signIn(candidate, email, password, "/professor/cursos");
    const after = await api<{ id: string; role: string }>(candidate, "/api/v1/auth/me");
    assert.equal(after.id, before.id);
    assert.equal(after.role, "teacher");
    await candidate.get(statusUrl);
    await notice(candidate, /Candidatura aprovada/);
    assert.match(await candidate.findElement(By.css("main")).getText(), /Documento conferido/);
    await candidate.get(`${baseUrl}/professor/cursos/novo`);
    const title = await candidate.wait(until.elementLocated(By.name("title")), wait);
    await title.sendKeys(`Curso de ${name}`);
    await candidate.findElement(By.name("subject")).sendKeys("Física");
    await candidate.findElement(By.name("summary")).sendKeys("Curso criado pela conta que acabou de ser aprovada.");
    await click(candidate, button("Salvar rascunho"));
    await candidate.wait(until.urlMatches(/\/professor\/cursos\/[^/]+\/editar$/), wait);
  }, null);
});
