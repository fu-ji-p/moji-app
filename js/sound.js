// 音声の再生。問題を出すときに読みこんでおき、押したらすぐ鳴るようにする。
// ファイルを丸ごと読んでから鳴らすのは、iPhone がオフラインの音声を直接は再生できないことがあるため
const urls = new Map(); // 名前 → Promise<blob の URL>
const ready = new Map(); // 名前 → 読みこみ終わった URL
const player = new Audio();
let playing = 0;

function fetchSound(name) {
  if (!urls.has(name)) {
    urls.set(name, fetch(`audio/${name}.mp3`).then(async (res) => {
      if (!res.ok) throw new Error(`音声がありません: ${name}`);
      const url = URL.createObjectURL(await res.blob());
      ready.set(name, url);
      return url;
    }).catch((e) => { urls.delete(name); throw e; }));
  }
  return urls.get(name);
}

export function preload(names) {
  for (const n of names) fetchSound(n).catch(() => {});
}

// onEnd は、鳴り終わったとき、または別の音に切りかわったときに1回だけ呼ぶ。鳴らせなければ false を返す
let endCurrent = null;
export async function play(name, onEnd = () => {}) {
  stop();
  const id = ++playing;
  endCurrent = onEnd;
  try {
    const url = ready.get(name) || (await fetchSound(name));
    if (id !== playing) return true;
    player.src = url;
    await player.play();
    return true;
  } catch {
    if (id !== playing) return true; // 次の音に切りかわっただけ
    stop();
    return false;
  }
}
export function stop() {
  playing++;
  player.pause();
  const f = endCurrent;
  endCurrent = null;
  f?.();
}
player.addEventListener("ended", stop);
