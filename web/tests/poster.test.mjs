import test from "node:test";
import assert from "node:assert/strict";
import { posterSources, POSTER_SIZES } from "../lib/poster.js";

test("posterSources: TMDB -> srcset w185/w342/w500, src w342", () => {
  const r = posterSources("https://image.tmdb.org/t/p/w500/6spxkjxCcog8HR3cLsDVROsjz3h.jpg");
  assert.equal(r.src, "https://image.tmdb.org/t/p/w342/6spxkjxCcog8HR3cLsDVROsjz3h.jpg");
  assert.equal(r.srcSet, "https://image.tmdb.org/t/p/w185/6spxkjxCcog8HR3cLsDVROsjz3h.jpg 185w, https://image.tmdb.org/t/p/w342/6spxkjxCcog8HR3cLsDVROsjz3h.jpg 342w, https://image.tmdb.org/t/p/w500/6spxkjxCcog8HR3cLsDVROsjz3h.jpg 500w");
  assert.equal(r.sizes, POSTER_SIZES);
  assert.deepEqual(Object.keys(r), ["srcSet", "sizes", "src"]);
  assert.equal(posterSources("https://image.tmdb.org/t/p/original/a.png").src, "https://image.tmdb.org/t/p/w342/a.png");
});

test("posterSources: URL khac / rong -> giu nguyen", () => {
  assert.deepEqual(posterSources("https://example.com/p.jpg"), { src: "https://example.com/p.jpg" });
  assert.deepEqual(posterSources("https://image.tmdb.org/t/p/w500/a.jpg?x=<script>"), { src: "https://image.tmdb.org/t/p/w500/a.jpg?x=<script>" });
  assert.deepEqual(posterSources(null), { src: null });
  assert.deepEqual(posterSources(""), { src: null });
});
