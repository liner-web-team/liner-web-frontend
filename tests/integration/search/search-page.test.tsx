//Проверяет страницу поиска: вкладки, карточки и историю запросов.

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dependencies } from "../../../src/config/dependencies";
import SearchPage from "../../../src/pages/SearchPage";
import { useAuthStore } from "../../../src/store/auth.store";
import { useSearchStore } from "../../../src/store/search.store";

const HISTORY_KEY = "liner.search-history:guest";

//Перед каждым тестом: чистая память и ненастоящий сервер
beforeEach(() => {
  localStorage.clear();
  useAuthStore.getState().setUser(null);
  useSearchStore.getState().reset();
  vi.spyOn(dependencies.catalogService, "searchTracks").mockResolvedValue({
    items: [],
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

//Печатает текст в поле поиска
function type(text: string) {
  fireEvent.change(screen.getByLabelText("Search songs"), {
    target: { value: text },
  });
}

describe("SearchPage", () => {
  //Вкладка Artists просит у сервера исполнителей, нажатие ищет их песни
  it("shows artists and opens their songs", async () => {
    const searchCards = vi
      .spyOn(dependencies.catalogService, "searchCards")
      .mockResolvedValue({
        items: [{ id: "a1", type: "artist", name: "Queen" }],
      });
    render(<SearchPage />);

    type("que");
    fireEvent.click(screen.getByRole("button", { name: "Artists" }));
    fireEvent.click(await screen.findByRole("button", { name: /Queen/ }));

    expect(searchCards).toHaveBeenCalledWith(
      "que",
      "artist",
      expect.any(AbortSignal)
    );
    expect(screen.getByLabelText("Search songs")).toHaveValue("Queen");
    expect(screen.getByRole("button", { name: "Songs" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });

  //Если сервер ответил ошибкой, можно попробовать ещё раз
  it("retries after an error", async () => {
    vi.spyOn(dependencies.catalogService, "searchCards")
      .mockRejectedValueOnce(new Error("Network"))
      .mockResolvedValueOnce({
        items: [{ id: "b1", type: "album", title: "Greatest Hits" }],
      });
    render(<SearchPage />);

    type("queen");
    fireEvent.click(screen.getByRole("button", { name: "Albums" }));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("button", { name: /Greatest Hits/ })
    ).toBeInTheDocument();
  });

  //Запрос из истории можно повторить
  it("repeats a search from the history", () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(["adele"]));
    render(<SearchPage />);

    fireEvent.click(screen.getByRole("button", { name: "adele" }));

    expect(screen.getByLabelText("Search songs")).toHaveValue("adele");
  });

  //Историю можно очистить
  it("clears the history", () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(["adele"]));
    render(<SearchPage />);

    fireEvent.click(screen.getByRole("button", { name: "Clear history" }));

    expect(
      screen.queryByRole("button", { name: "adele" })
    ).not.toBeInTheDocument();
    expect(localStorage.getItem(HISTORY_KEY)).toBe("[]");
  });

  //Запрос пользователя А не должен попасть к пользователю Б
  it("does not share a search between accounts", async () => {
    useAuthStore.getState().setUser({ id: "user-a" });
    const page = render(<SearchPage />);
    type("private-A");
    page.unmount();

    useAuthStore.getState().setUser({ id: "user-b" });
    render(<SearchPage />);
    await new Promise((resolve) => setTimeout(resolve, 1700));

    expect(screen.getByLabelText("Search songs")).toHaveValue("");
    expect(localStorage.getItem("liner.search-history:user-b")).toBeNull();
  });

  //Аккаунт сменился, пока страница открыта: видна история нового пользователя
  it("shows the history of the current account", () => {
    localStorage.setItem("liner.search-history:user-a", '["adele"]');
    localStorage.setItem("liner.search-history:user-b", '["queen"]');
    useAuthStore.getState().setUser({ id: "user-a" });
    render(<SearchPage />);
    expect(screen.getByRole("button", { name: "adele" })).toBeInTheDocument();

    act(() => useAuthStore.getState().setUser({ id: "user-b" }));

    expect(
      screen.queryByRole("button", { name: "adele" })
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "queen" })).toBeInTheDocument();
  });

  //На вкладке Artists песни не ищем, а при возврате на Songs ищем один раз
  it("searches songs only on the songs tab", async () => {
    const searchTracks = vi.mocked(dependencies.catalogService.searchTracks);
    const searchCards = vi
      .spyOn(dependencies.catalogService, "searchCards")
      .mockResolvedValue({ items: [] });
    render(<SearchPage />);

    type("queen");
    fireEvent.click(screen.getByRole("button", { name: "Artists" }));
    await vi.waitFor(() => expect(searchCards).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(searchTracks).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Songs" }));
    await vi.waitFor(() => expect(searchTracks).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Artists" }));
    fireEvent.click(screen.getByRole("button", { name: "Songs" }));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(searchTracks).toHaveBeenCalledTimes(1);
  });

  //Сменили вкладку: запрос прошлой вкладки отменяется
  it("cancels the request of the previous tab", async () => {
    const searchCards = vi
      .spyOn(dependencies.catalogService, "searchCards")
      .mockReturnValue(new Promise(() => {}));
    render(<SearchPage />);

    type("queen");
    fireEvent.click(screen.getByRole("button", { name: "Artists" }));
    await vi.waitFor(() => expect(searchCards).toHaveBeenCalledTimes(1));
    const signal = searchCards.mock.calls[0][2];
    expect(signal?.aborted).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Albums" }));

    expect(signal?.aborted).toBe(true);
  });
  //Ушли со вкладки Songs: запрос песен отменяется, а при возврате уходит снова
  it("cancels the songs request when the tab changes", async () => {
    const searchTracks = vi
      .mocked(dependencies.catalogService.searchTracks)
      .mockReturnValue(new Promise(() => {}));
    vi.spyOn(dependencies.catalogService, "searchCards").mockResolvedValue({
      items: [],
    });
    render(<SearchPage />);

    type("queen");
    await vi.waitFor(() => expect(searchTracks).toHaveBeenCalledTimes(1));
    const signal = searchTracks.mock.calls[0][1];
    expect(signal?.aborted).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Albums" }));
    expect(signal?.aborted).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Songs" }));
    await vi.waitFor(() => expect(searchTracks).toHaveBeenCalledTimes(2));
  });

  //Новый запрос сохраняется, а недописанный вариант заменяется
  it("saves a finished search", async () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(["que"]));
    render(<SearchPage />);

    type("queen");

    await vi.waitFor(
      () => expect(localStorage.getItem(HISTORY_KEY)).toBe('["queen"]'),
      { timeout: 3000 }
    );
  });
});
