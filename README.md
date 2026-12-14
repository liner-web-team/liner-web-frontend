# Liner Web Frontend

Веб-клиент музыкальной платформы **Liner**.

---

## Технологический стек

* **Фреймворк:** React 19, TypeScript 6, Vite 8
* **Стилизация:** Tailwind CSS v4 (`@tailwindcss/vite`)
* **Маршрутизация:** React Router v8
* **Состояние и запросы:** Zustand v5, Axios
* **Тестирование и качество кода:** Vitest, Testing Library, ESLint 10
* **Пакетный менеджер:** `pnpm@12.18.0` (Node.js `24.x`)

---

## Установка и локальный запуск

### 1. Требования
* Node.js `>= 24`
* `pnpm` (`corepack enable && corepack prepare pnpm@12.18.0 --activate`)

### 2. Переменные окружения
Создайте `.env` в корне репозитория на основе `.env.example`:

```env
# Для локальной разработки с локальным бэкендом:
VITE_API_URL=http://127.0.0.1:3000

# Или для работы с тестовым API в облаке:
# VITE_API_URL=https://web-api.notliner.lol
```

> Переменная `VITE_API_URL` обязательна как для сборки (`pnpm build`), так и для прогона тестов (`pnpm test`).

### 3. Установка зависимостей и запуск
```bash
# Установка зависимостей строго по lock-файлу
pnpm install --frozen-lockfile

# Запуск dev-сервера (по умолчанию http://localhost:5173)
pnpm dev
```

---

## Доступные проверки (CI Scripts)

```bash
# Проверка линтера (ESLint)
pnpm lint

# Запуск unit- и интеграционных тестов (Vitest)
VITE_API_URL=https://web-api.notliner.lol pnpm test

# Проверка TypeScript (tsc -b) и production-сборка в ./dist
VITE_API_URL=https://web-api.notliner.lol pnpm build
```

---

## Структура каталогов

```text
├── .github/workflows/
│   ├── verify.yml          # CI: lint, test, build на PR и push
│   └── deploy.yml          # CD: сборка и деплой в AWS S3 + CloudFront (OIDC)
├── public/                 # Статические ресурсы (favicon.svg)
├── src/
│   ├── api/                # Axios-клиент, обработка ошибок и API-эндпоинты
│   ├── components/         # UI-компоненты (auth, dashboard, home, layout, player, ui)
│   ├── config/             # Конфигурация env и DI
│   ├── data/               # Mock-данные для домашней ленты и каталога
│   ├── hooks/              # Пользовательские React-хуки (useAuth, useMockQuery)
│   ├── layouts/            # Общие макеты страниц (DashboardLayout)
│   ├── pages/              # Страницы приложения (Auth, Home, Search, Library, Profile, Settings)
│   ├── providers/          # Контексты (MusicPlayer)
│   ├── routes/             # Роутер и ProtectedRoute
│   ├── services/           # Бизнес-логика авторизации
│   ├── store/              # Zustand-хранилище (auth.store)
│   ├── styles/             # CSS-модули и темы
│   ├── types/              # TypeScript-контракты и интерфейсы
│   └── utils/              # Вспомогательные функции
└── tests/                  # Unit- и интеграционные тесты (Vitest)
```

---

## Регламент работы с ветками и CI/CD

* Основная интеграционная ветка: **`develop`**. Прямые пуши в `develop` запрещены — все изменения вносятся через **Pull Request**.
* Для новой задачи создаётся ветка от `develop` вида:
  * `feature/<название>` (или `feature/SCRUM-XXX-описание`)
  * `fix/<название>`
* При создании Pull Request в `develop` автоматически запускается **`verify.yml`** (`lint`, `test`, `build`).
* После слияния в `develop` запускается **`deploy.yml`**, который:
  1. Собирает production-бандл с `VITE_API_URL=https://web-api.notliner.lol`.
  2. Загружает статику `./dist` в приватный S3-бакет AWS (`eu-north-1`) через **AWS OIDC** (без статичных ключей).
  3. Выполняет инвалидацию кэша **AWS CloudFront**.

---

## Текущие ограничения mock-функциональности

На текущем этапе часть функциональности работает на локальных mock-данных (`src/data/mockHome.ts`, `src/data/mockSongs.ts`, `src/hooks/useMockQuery.ts`) и готовится к поэтапной интеграции с backend API:

* **Авторизация (`/auth/*`):** интегрирована с Fastify API (`login`, `register`, `me` через JWT и refresh-cookie). В интерфейсе сохраняется fallback/mock-обвязка в `mockAuth.ts` для изолированных тестов.
* **Главная страница, поиск, библиотека и плеер:** отображают демонстрационные треки, миксы и карточки друзей из `mockHome.ts` / `mockSongs.ts` (аудиопотоки R2 и реальный каталог подключаются на следующих спринтах).
* **Профиль и настройки:** работают с состоянием клиента без сохранения изменений настроек на бэкенд.
