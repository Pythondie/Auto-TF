"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Clock, Clapperboard, ExternalLink, Film, ListVideo, Pencil, Play, Plus, Star, Tv, MonitorPlay } from "lucide-react";
import UniversalPlayer from "../../_components/LazyPlayer";
import { usePlan } from "../../_lib/plan";
import { readProgress, saveProgress } from "../../_lib/progress";
import PartyPanel, { usePartyRoom } from "./PartyPanel";
import EpisodeForm from "./EpisodeForm";
import { episodeLabel, useCinemaSession, useEpisodes, useTmdb } from "./hooks";
import { Glass, TmdbNotice } from "./ui";
import { Skeleton } from "../../_ui/Skeleton";
import { EmptyState } from "../../_ui/States";
import Tooltip from "../../_ui/Tooltip";

/** Doc / ghi ?v=<id nguon> tren URL bang history (KHONG dieu huong -> khong tai lai trang). */
const readParam = (k) => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(k));
function writeParam(k, v) {
  const url = new URL(window.location.href);
  if (v) url.searchParams.set(k, v);
  else url.searchParams.delete(k);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
}

function Meta({ icon: Icon, children }) {
  return <span className="inline-flex items-center gap-1.5 text-sm text-stone-400"><Icon className="size-4 text-stone-500" />{children}</span>;
}

/** 1 dong trong danh sach phat. */
function PlaylistRow({ active, disabled, onClick, number, title, sub, thumb, chips, children }) {
  return (
    <li className={`group relative flex flex-wrap items-stretch gap-x-3 gap-y-1.5 rounded-xl border p-2 transition ${active
      ? "border-accent-200/30 bg-gradient-to-r from-accent-300/[0.12] to-transparent shadow-[0_0_24px_-10px_color-mix(in_srgb,var(--color-accent-400)_70%,transparent)]"
      : disabled ? "border-transparent opacity-55" : "border-transparent hover:border-white/10 hover:bg-white/[0.04]"}`}
    >
      <button type="button" onClick={onClick} disabled={disabled} aria-current={active ? "true" : undefined}
        className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-not-allowed"
      >
        <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-black/50 sm:w-28">
          {thumb
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={thumb} alt="" width={320} height={180} loading="lazy" decoding="async" className="size-full object-cover" />
            : <div className="grid size-full place-items-center font-mono text-sm text-stone-500">{number ?? "•"}</div>}
          {active && <div className="absolute inset-0 grid place-items-center bg-black/45"><Play className="size-5 fill-accent-100 text-accent-100" /></div>}
        </div>
        <div className="min-w-0 flex-1">
          <p className={`line-clamp-1 text-sm ${active ? "text-accent-50" : "text-stone-200"}`}>{number != null && <span className="mr-1.5 font-mono text-xs text-stone-500">{number}.</span>}{title}</p>
          {sub && <p className="mt-0.5 line-clamp-2 text-xs text-stone-500">{sub}</p>}
        </div>
      </button>
      {children && <div className="flex shrink-0 flex-col items-end justify-center gap-1">{children}</div>}
      {chips && <div className="basis-full pl-[6.75rem] sm:pl-[7.75rem]">{chips}</div>}
    </li>
  );
}

function SourceChips({ links, current, onPick, type }) {
  if (links.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {links.map((l, i) => (
        <Tooltip key={l.id} label={episodeLabel(l, type)}>
          <button type="button" onClick={() => onPick(l)}
            className={`rounded-full border px-2 py-0.5 text-xs ${current === l.id ? "border-accent-200/40 bg-accent-300/15 text-accent-100" : "border-white/10 text-stone-400 hover:text-stone-200"}`}
          >
            {l.meta.label || `Nguồn ${i + 1}`}
          </button>
        </Tooltip>
      ))}
    </div>
  );
}

export default function TitleView({ id }) {
  const type = id.startsWith("tv-") ? "tv" : "movie";
  const { admin } = useCinemaSession();
  const plan = usePlan();
  const userRole = admin ? "admin" : plan.role;
  const { data: detail, error, retry } = useTmdb(`/api/movies/${id}`);
  const links = useEpisodes(id);
  const [current, setCurrent] = useState(null); // id nguon dang phat
  const [trailer, setTrailer] = useState(false);
  const [userPicked, setUserPicked] = useState(false); // chi tu phat sau khi nguoi dung chon (khong tu phat luc mo trang)
  const [season, setSeason] = useState(null);
  const [draft, setDraft] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [posterBroken, setPosterBroken] = useState(false);
  const playerRef = useRef(null);
  const formRef = useRef(null);

  // Mua: tu TMDB + mua co trong cac link da them (TMDB loi van chon duoc)
  const seasons = useMemo(() => {
    if (type !== "tv") return [];
    const map = new Map((detail?.seasons || []).map((s) => [s.number, s]));
    for (const l of links) if (l.meta.season != null && !map.has(l.meta.season)) map.set(l.meta.season, { number: l.meta.season, name: `Mùa ${l.meta.season}`, episodes: 0 });
    return [...map.values()].sort((a, b) => (a.number === 0) - (b.number === 0) || a.number - b.number); // "Dac biet" (0) xuong cuoi
  }, [type, detail, links]);

  useEffect(() => {
    if (type !== "tv" || season != null || !seasons.length) return;
    const fromLink = links.find((l) => l.id === readParam("v"))?.meta.season;
    setSeason(fromLink ?? links[0]?.meta.season ?? seasons[0].number);
  }, [type, season, seasons, links]);

  const { data: seasonData, loading: seasonLoading } = useTmdb(type === "tv" && season != null && detail ? `/api/movies/${id}/season/${season}` : null);

  // Chon nguon ban dau: ?v= tren URL -> tap dang xem do lan truoc (localStorage) -> nguon dau tien
  const [lastWatched, setLastWatched] = useState(null); // { linkId, label } - nut "Xem tiep"
  useEffect(() => {
    if (current && links.some((l) => l.id === current)) return;
    const fromUrl = readParam("v");
    const saved = readProgress(`title:${id}`);
    const resume = links.find((l) => l.id === saved?.linkId);
    const pick = links.find((l) => l.id === fromUrl) || resume || links[0];
    if (resume && pick === resume) setLastWatched(saved);
    setCurrent(pick?.id || null);
  }, [links, current, id]);

  const playing = links.find((l) => l.id === current) || null;
  // Nguon du phong cho tap dang phat: meta.sources (admin khai bao) + cac link KHAC cua cung tap (cung mua / tap)
  const fallbacks = useMemo(() => {
    if (!playing) return [];
    const same = links.filter((l) => l.id !== playing.id && (l.meta.season ?? null) === (playing.meta.season ?? null) && (l.meta.episode ?? null) === (playing.meta.episode ?? null));
    return [...(Array.isArray(playing.meta.sources) ? playing.meta.sources : []), ...same.map((l) => l.url)];
  }, [links, playing]);
  const order = links; // da sap theo mua / tap

  // Phong xem chung: ?party=<ma phong> tren URL -> vao phong (nguon do chu phong chon)
  const party = usePartyRoom({
    mediaId: id,
    userRole,
    onJoin: (room) => {
      setTrailer(false);
      setUserPicked(true);
      writeParam("v", room.linkId);
      setCurrent(room.linkId);
    },
  });
  const followHost = useCallback((linkId) => {
    if (!links.some((l) => l.id === linkId)) return;
    setCurrent(linkId);
    writeParam("v", linkId);
    const item = links.find((l) => l.id === linkId);
    if (type === "tv" && item?.meta.season != null) setSeason(item.meta.season);
  }, [links, type]);

  const play = useCallback((item) => {
    setTrailer(false);
    setUserPicked(true);
    setCurrent(item.id);
    setLastWatched(null);
    saveProgress(`title:${id}`, { linkId: item.id, label: episodeLabel(item, type) }); // mo lai trang -> chon san tap nay
    writeParam("v", item.id);
    if (type === "tv" && item.meta.season != null) setSeason(item.meta.season);
    // Cuon toi trinh phat neu dang o duoi (mobile)
    const box = playerRef.current?.getBoundingClientRect();
    if (box && (box.top < 0 || box.top > window.innerHeight * 0.6)) playerRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [type, id]);

  const playNext = useCallback(() => {
    const i = order.findIndex((l) => l.id === current);
    if (i >= 0 && i < order.length - 1) play(order[i + 1]);
  }, [order, current, play]);

  const openForm = (d) => {
    setDraft(d ? { ...d } : { meta: { season: type === "tv" ? season : null } });
    setFormOpen(true);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const title = detail?.title || playing?.meta.show || links[0]?.meta.show || (type === "tv" ? "Phim bộ" : "Phim");
  const poster = detail?.poster || links.find((l) => l.meta.poster)?.meta.poster || null;
  const playerUrl = trailer && detail?.trailer ? `https://www.youtube.com/watch?v=${detail.trailer.key}` : playing?.url || "";
  const nowLabel = trailer ? `Trailer · ${detail?.trailer?.name || ""}` : playing ? episodeLabel(playing, type) : "";

  useEffect(() => {
    if (title) document.title = `${title} · Rạp phim · Website của Trọng Đại`;
  }, [title]);

  // Tap cua mua dang chon (TMDB) + link gan voi tung tap
  const seasonLinks = links.filter((l) => type === "tv" && l.meta.season === season);
  const tmdbEpisodes = seasonData?.season === season ? seasonData.episodes : null;
  const extraLinks = tmdbEpisodes ? seasonLinks.filter((l) => !tmdbEpisodes.some((e) => e.number === l.meta.episode)) : seasonLinks;

  return (
    <>
      {/* ---------------- Hero */}
      <section className="relative -mx-4 mb-8 overflow-hidden rounded-none px-4 sm:mx-0 sm:rounded-3xl sm:border sm:border-white/[0.06] sm:px-0">
        {detail?.backdrop && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={detail.backdrop} alt="" aria-hidden="true" width={1280} height={720} decoding="async" className="absolute inset-0 -z-10 size-full object-cover opacity-25 [mask-image:linear-gradient(180deg,#000_30%,transparent)]" />
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink-950 via-ink-950/80 to-transparent" />
        <div className="flex flex-col gap-6 py-6 sm:flex-row sm:p-8">
          <div className="mx-auto w-40 shrink-0 overflow-hidden rounded-2xl border border-white/10 shadow-[0_30px_60px_-25px_rgb(var(--shade)/0.95),0_0_40px_-18px_color-mix(in_srgb,var(--color-accent-400)_45%,transparent)] sm:mx-0 sm:w-48">
            {poster && !posterBroken
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={poster} alt={`Poster ${title}`} width={342} height={513} decoding="async" fetchPriority="high" onError={() => setPosterBroken(true)} className="aspect-[2/3] w-full object-cover" />
              : <div className="grid aspect-[2/3] place-items-center bg-gradient-to-br from-blood-950 to-ink-950"><Clapperboard className="size-10 text-stone-500" /></div>}
          </div>
          <div className="min-w-0 flex-1">
            <p className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.35em] text-stone-500">
              {type === "tv" ? <Tv className="size-3.5" /> : <Film className="size-3.5" />} {type === "tv" ? "Phim bộ" : "Phim lẻ"}
            </p>
            <h1 className="mt-2 pb-1 font-display text-4xl font-semibold leading-tight tracking-[-0.01em] sm:text-5xl"><span className="text-silver">{title}</span></h1>
            {detail?.originalTitle && detail.originalTitle !== detail.title && <p className="mt-1 text-sm italic text-stone-500">{detail.originalTitle}</p>}
            {detail?.tagline && <p className="mt-2 font-display text-lg italic text-accent-100/70">“{detail.tagline}”</p>}
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
              {detail?.year && <Meta icon={CalendarDays}>{detail.year}</Meta>}
              {detail?.runtime && <Meta icon={Clock}>{detail.runtime} phút</Meta>}
              {detail?.rating ? <Meta icon={Star}>{detail.rating.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 10 <span className="text-stone-500">({Number(detail.votes || 0).toLocaleString("vi-VN")})</span></Meta> : null}
              {type === "tv" && detail?.seasons?.length ? <Meta icon={ListVideo}>{detail.seasons.filter((s) => s.number > 0).length} mùa</Meta> : null}
            </div>
            {detail?.genres?.length ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {detail.genres.map((g) => <span key={g} className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-0.5 text-xs text-stone-400">{g}</span>)}
              </div>
            ) : null}
            {detail && (detail.overview && detail.overviewLang !== "en" ? (
              <p className="mt-4 max-w-3xl text-sm leading-relaxed text-stone-300 sm:text-base">{detail.overview}</p>
            ) : (
              <div className="mt-4 max-w-3xl text-sm leading-relaxed text-stone-400 sm:text-base">
                <p>Chưa có mô tả tiếng Việt.</p>
                {detail.overview && (
                  <details className="mt-1">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center text-xs text-stone-400 hover:text-stone-200">Xem mô tả tiếng Anh (TMDB)</summary>
                    <p lang="en" className="text-sm text-stone-300">{detail.overview}</p>
                  </details>
                )}
              </div>
            ))}
            <div className="mt-5 flex flex-wrap gap-2">
              {links.length > 0 && (
                <button type="button" onClick={() => play(playing || links[0])}
                  className="inline-flex items-center gap-1.5 rounded-full border border-accent-100/30 bg-gradient-to-b from-accent-500 to-accent-700 px-5 py-2.5 text-sm font-medium text-accent-950 shadow-[0_0_22px_-6px_color-mix(in_srgb,var(--color-accent-400)_85%,transparent)] transition hover:shadow-[0_0_32px_-4px_color-mix(in_srgb,var(--color-accent-400)_95%,transparent)]"
                >
                  <Play className="size-4 fill-current" /> {lastWatched ? `Xem tiếp · ${lastWatched.label}` : "Xem ngay"}
                </button>
              )}
              {detail?.trailer && (
                <button type="button" onClick={() => { setTrailer(true); setUserPicked(true); playerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
                  className="inline-flex items-center gap-1.5 lg lg-i rounded-full px-5 py-2.5 text-sm text-stone-100"
                >
                  <MonitorPlay className="size-4" /> Trailer
                </button>
              )}
              {detail?.tmdbUrl && (
                <a href={detail.tmdbUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-control px-3 py-2.5 text-sm text-stone-500 hover:text-stone-300"
                >
                  TMDB <ExternalLink className="size-3.5" />
                </a>
              )}
            </div>
            {links.length > 0 && (
              <p className="mt-3 max-w-3xl text-xs leading-relaxed text-stone-400" data-testid="title-external-note">
                Nguồn phát là liên kết bên ngoài; website không lưu trữ phim. Chất lượng và độ phân giải tùy nguồn, có thể thay đổi hoặc ngừng hoạt động.
              </p>
            )}
          </div>
        </div>
      </section>

      {error && <div className="mb-6"><TmdbNotice error={error} onRetry={retry} /></div>}

      {/* ---------------- Trinh phat + danh sach phat */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4" ref={playerRef}>
          <UniversalPlayer
            url={playerUrl}
            title={nowLabel || title}
            poster={detail?.backdrop || undefined}
            subtitles={trailer ? [] : playing?.meta.subtitles || []}
            fallbacks={trailer ? undefined : fallbacks}
            resumeKey={trailer || !playing ? undefined : `media:${id}:${playing.id}`}
            autoPlay={userPicked}
            onEnded={trailer || (party.room && !party.room.isHost) ? undefined : playNext}
            userRole={userRole}
            party={party.room && !trailer ? { room: party.room.room, host: party.room.isHost, linkId: current } : null}
            onPartyLink={followHost}
            onPartyEnd={party.ended}
          />
          <PartyPanel party={party} userRole={userRole} mediaId={id} title={title} playing={trailer ? null : playing} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-stone-500">Đang phát</p>
              <p className="truncate text-base text-stone-100">{nowLabel || "Chưa chọn nguồn"}</p>
            </div>
            {admin && playing && !trailer && (
              <button type="button" onClick={() => openForm(playing)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-stone-400 hover:border-accent-200/30 hover:text-accent-100"
              >
                <Pencil className="size-3.5" /> Sửa nguồn này
              </button>
            )}
          </div>

          {admin && (
            <div ref={formRef}>
              {formOpen ? (
                <EpisodeForm detail={detail} tmdbId={id} type={type} draft={draft} onClose={() => setFormOpen(false)}
                  onSaved={(saved) => { if (saved && !current) play(saved); }}
                />
              ) : (
                <button type="button" onClick={() => openForm(null)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-accent-200/25 bg-accent-300/[0.03] py-4 text-sm text-accent-100/80 transition hover:border-accent-200/45 hover:bg-accent-300/[0.07] hover:shadow-[0_0_30px_-12px_color-mix(in_srgb,var(--color-accent-400)_70%,transparent)]"
                >
                  <Plus className="size-4" /> Thêm link video (admin)
                </button>
              )}
            </div>
          )}
        </div>

        <Glass as="aside" className="h-fit p-3 sm:p-4 lg:sticky lg:top-6" aria-label="Danh sách phát">
          <h2 className="mb-3 flex items-center gap-2 px-1 font-display text-xl text-stone-100">
            <ListVideo className="size-5 text-accent-200/80" /> {type === "tv" ? "Danh sách tập" : "Các phần"}
          </h2>

          {type === "tv" && seasons.length > 0 && (
            <div role="tablist" aria-label="Mùa" className="mb-3 flex gap-1 overflow-x-auto pb-1">
              {seasons.map((s) => (
                <button key={s.number} type="button" role="tab" aria-selected={season === s.number} onClick={() => setSeason(s.number)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition ${season === s.number ? "bg-accent-300/15 text-accent-100 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-accent-400)_35%,transparent)]" : "text-stone-400 hover:bg-white/[0.05] hover:text-stone-200"}`}
                >
                  {s.number === 0 ? "Đặc biệt" : s.name || `Mùa ${s.number}`}
                </button>
              ))}
            </div>
          )}

          <ul className="max-h-[32rem] space-y-1 overflow-y-auto pr-1 lg:max-h-[calc(100dvh-12rem)]">
            {type === "tv" ? (
              <>
                {seasonLoading && !tmdbEpisodes && Array.from({ length: 4 }, (_, i) => <li key={i} aria-hidden="true"><Skeleton className="h-16 w-full" rounded="rounded-xl" /></li>)}
                {tmdbEpisodes?.map((e) => {
                  const epLinks = seasonLinks.filter((l) => l.meta.episode === e.number);
                  const active = epLinks.some((l) => l.id === current) && !trailer;
                  return (
                    <PlaylistRow key={e.number} number={e.number} title={e.name} thumb={e.still} active={active} disabled={!epLinks.length}
                      sub={epLinks.length ? e.overview || e.airDate : "Chưa có nguồn"} onClick={() => epLinks[0] && play(epLinks[0])}
                      chips={epLinks.length > 1 ? <SourceChips links={epLinks} current={current} onPick={play} type={type} /> : null}
                    >
                      {admin && (
                        <button type="button" onClick={() => openForm({ meta: { season, episode: e.number } })} aria-label={`Thêm link tập ${e.number}`}
                          className="grid size-7 place-items-center rounded-full text-stone-500 opacity-70 hover:bg-accent-300/10 hover:text-accent-100 group-hover:opacity-100"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      )}
                    </PlaylistRow>
                  );
                })}
                {extraLinks.map((l) => (
                  <PlaylistRow key={l.id} number={l.meta.episode} title={episodeLabel(l, type)} sub={l.meta.source ? `Nguồn ${l.meta.source}` : null} active={l.id === current && !trailer} onClick={() => play(l)} />
                ))}
                {!seasonLoading && !tmdbEpisodes?.length && !extraLinks.length && (
                  <li><EmptyState compact icon={Tv} title="Chưa có tập nào được thắp" description={admin ? "Bấm “Thêm link video” để thêm tập đầu tiên." : "Quay lại sau – admin sẽ sớm thêm tập phim."} /></li>
                )}
              </>
            ) : (
              <>
                {links.map((l, i) => (
                  <PlaylistRow key={l.id} number={l.meta.episode ?? i + 1} title={episodeLabel(l, type)} thumb={i === 0 ? detail?.backdrop : null}
                    sub={l.meta.subtitles?.length ? `${l.meta.subtitles.length} phụ đề · ${l.meta.source || ""}` : l.meta.source || null}
                    active={l.id === current && !trailer} onClick={() => play(l)}
                  />
                ))}
                {!links.length && <li className="px-2 py-6 text-center text-sm text-stone-500">Chưa có nguồn phát{admin ? " – bấm “Thêm link video”." : "."}</li>}
              </>
            )}
          </ul>

          {/* Phim le thuoc bo suu tap (vd. 8 phan Harry Potter) */}
          {detail?.collection?.parts?.length > 1 && (
            <div className="mt-4 border-t border-white/[0.06] pt-3">
              <p className="mb-2 px-1 font-mono text-xs uppercase tracking-[0.25em] text-stone-500">{detail.collection.name}</p>
              <ol className="space-y-0.5">
                {detail.collection.parts.map((p, i) => (
                  <li key={p.id}>
                    <Link href={`/cinema/${p.id}`} prefetch={false} aria-current={p.id === id ? "page" : undefined}
                      className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition ${p.id === id ? "bg-accent-300/10 text-accent-100" : "text-stone-400 hover:bg-white/[0.04] hover:text-stone-200"}`}
                    >
                      <span className="w-5 font-mono text-xs text-stone-500">{i + 1}</span>
                      <span className="line-clamp-1 flex-1">{p.title}</span>
                      <span className="font-mono text-xs text-stone-500">{p.year || ""}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </Glass>
      </div>
    </>
  );
}
