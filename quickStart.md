# Quick Start

Playwright + Stagehand монітор квіза реєстрації. Прохід створює **реальні** сутності на stage і
скасовує їх у teardown.

## Змінні оточення (`.env`)

Скопіювати `.env.example` → `.env` і заповнити:

| Змінна | Обов'язкова | Призначення |
|---|---|---|
| `BASE_URL` | **так** | Origin stage-середовища (напр. `https://<stage-host>`). Усі URL квіза/API збираються з нього. |
| `ANTHROPIC_API_KEY` | ні | Вмикає AI self-heal (Stagehand). Без нього self-heal = випадкова валідна відповідь. |
| `START_URL` | ні | Повний стартовий URL. За замовчуванням = `BASE_URL` + стартовий маршрут. |
| `CDP_PORT` | ні | Порт для під'єднання Stagehand до браузера (дефолт `9222`). |
| `AB_VARIANT_PIN` | ні | Заготовка під пін A/B-варіанта (механізм ще не підключено). |

## Локально

```bash
npm ci                                   # залежності
npx playwright install --with-deps chromium   # браузер (один раз)
cp .env.example .env                     # і вписати BASE_URL

npm run typecheck                        # швидкий гейт (tsc --noEmit)
npm test                                 # повний прогін: бронює РЕАЛЬНИЙ урок + скасовує в teardown
npx playwright test --grep @book         # той самий тест точково

npm run test:list                        # зібрати спеки без запуску (перевірка конфігу)
npm run allure:serve                     # згенерувати й відкрити Allure-звіт (потрібна Java)
```

> Ніколи не передавати `--reporter=` у CLI — це вимикає Allure й губить докази cleanup.

## CI (GitHub Actions)

Один workflow — `.github/workflows/monitor.yml`, **тільки ручний запуск**:
**Actions → Quiz monitor → Run workflow**.

Потрібно налаштувати в репозиторії (Settings):
- **Variables** → `BASE_URL`
- **Secrets** → `ANTHROPIC_API_KEY`

Після прогону генерується Allure-звіт (з історією попередніх запусків) і публікується в гілку
`gh-pages`.

## Звіт

Опублікований Allure-звіт: **https://ar7nic.github.io/KwizTest/**
