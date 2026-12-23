import { ApiError, errorMessage, request, SITE_URL } from "~/lib/api";

const answer = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
const fetchMock = jest.fn();
beforeEach(() => {
  global.fetch = fetchMock.mockReset().mockResolvedValue(answer(200, { ok: true }));
});
afterEach(() => jest.useRealTimers());

const sent = () => fetchMock.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }];

it("asks the site over HTTPS, with the token", async () => {
  expect(SITE_URL).toMatch(/^https:/);
  await expect(request("books", { token: "abc" })).resolves.toEqual({ ok: true });
  expect(sent()).toEqual([
    `${SITE_URL}/api/mobile/books`,
    expect.objectContaining({ method: "GET", headers: { Authorization: "Bearer abc" }, body: undefined }),
  ]);
});

it("sends JSON, or a photo's bytes as they are", async () => {
  await request("weights", { body: { name: "matcha" } });
  expect(sent()[1]).toMatchObject({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: '{"name":"matcha"}',
  });
  fetchMock.mockClear();
  const photo = new Uint8Array([255, 216, 255]);
  await request("photos", { body: photo });
  expect(sent()[1].headers["Content-Type"]).toBe("image/jpeg");
  expect(sent()[1].body).toBe(photo);
});

it("passes on the site's own words when it refuses", async () => {
  fetchMock.mockResolvedValue(answer(422, { error: "Give it a name." }));
  await expect(request("books")).rejects.toMatchObject({ status: 422, message: "Give it a name." });
});

it("copes with an answer that isn't JSON", async () => {
  fetchMock.mockResolvedValue({ ok: false, status: 502, json: async () => JSON.parse("<html>") });
  await expect(request("books")).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/try again/) });
});

it("says so when there's no connection", async () => {
  fetchMock.mockRejectedValue(new TypeError("Network request failed"));
  await expect(request("books")).rejects.toMatchObject({ status: 0, message: expect.stringMatching(/connection/) });
});

it.each([
  ["a page", {}, 20_000],
  ["adding a recipe", { body: { url: "x" } }, 60_000],
])("gives up on %s that never answers", async (_, options, wait) => {
  jest.useFakeTimers();
  fetchMock.mockImplementation(
    (_url: string, { signal }: RequestInit) =>
      new Promise((_resolve, reject) => signal!.addEventListener("abort", () => reject(new Error("aborted")))),
  );
  const done = jest.fn();
  request("books", options).catch(done);
  await jest.advanceTimersByTimeAsync(wait - 1);
  expect(done).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(done).toHaveBeenCalledWith(expect.objectContaining({ status: 0 }));
});

it("only shows messages meant for people", () => {
  expect(errorMessage(new ApiError("Try later.", 503))).toBe("Try later.");
  expect(errorMessage(new TypeError("x is not a function"))).not.toMatch(/function/);
});
