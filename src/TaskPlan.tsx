import { useEffect, useState } from "react"
import { supabase } from "./lib/supabase"

export type Plan = { start?: string; finish?: string; images: string[] }
const bucket = supabase.storage.from("task-images")

export function localTime(value?: string | null) {
  if (!value) return ""
  const d = new Date(value)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}

export function inDay(task: Plan, day: string) {
  const from = task.start?.slice(0, 10)
  const to = task.finish?.slice(0, 10)
  return (!from && !to) || ((from || to)! <= day && (to || from)! >= day)
}

export function PlanSummary({ plan }: { plan: Plan }) {
  const stamp = (s: string) => s.replace("T", " ").replace(/-/g, "/")
  const { start, finish, images } = plan
  if (!start && !finish && !images.length) return null
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
      {(start || finish) && (
        <span className="inline-flex items-center gap-1.5">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 6v6l4 2" />
          </svg>
          {start && finish
            ? stamp(start) +
              " – " +
              (start.slice(0, 10) === finish.slice(0, 10)
                ? finish.slice(11)
                : stamp(finish))
            : start
              ? "预计开始 " + stamp(start)
              : "预计完成 " + stamp(finish!)}
        </span>
      )}
      {!!images.length && (
        <span className="rounded-md bg-indigo-50 px-2 py-1 text-indigo-600">
          {images.length} 张图片
        </span>
      )}
    </div>
  )
}

async function compress(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error("请选择 10 MB 以内的 JPG、PNG 或 WebP 图片。")
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement("canvas")
    const context = canvas.getContext("2d")!
    for (const max of [1920, 1440, 1080, 800]) {
      const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      context.fillStyle = "#fff"
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const encode = (type: string) =>
        new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, type, 0.84),
        )
      let blob = await encode("image/webp")
      if (blob?.type !== "image/webp") blob = await encode("image/jpeg")
      if (blob && blob.size <= 1048576) return blob
    }
    throw Error("图片压缩后仍超过 1 MB，请选择更小的图片。")
  } finally {
    bitmap.close()
  }
}

export async function removePictures(paths: string[]) {
  if (!paths.length) return true
  try {
    return !(await bucket.remove(paths)).error
  } catch {
    return false
  }
}

export async function uploadPictures(owner: string, id: string, files: Blob[]) {
  const paths: string[] = []
  try {
    for (const file of files) {
      const path =
        owner +
        "/" +
        id +
        "/" +
        crypto.randomUUID() +
        (file.type === "image/webp" ? ".webp" : ".jpg")
      const { error } = await bucket.upload(path, file, {
        contentType: file.type,
      })
      if (error) throw error
      paths.push(path)
    }
    return paths
  } catch (err) {
    await removePictures(paths)
    throw err
  }
}

function Picture({
  source,
  remove,
}: {
  source: Blob | string
  remove: () => void
}) {
  const [src, setSrc] = useState("")
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    let url = ""
    setSrc("")
    setFailed(false)
    async function load() {
      const blob =
        typeof source === "string"
          ? (await bucket.download(source)).data
          : source
      if (!active) return
      if (!blob) return setFailed(true)
      url = URL.createObjectURL(blob)
      setSrc(url)
    }
    load().catch(() => active && setFailed(true))
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [source])
  return (
    <div className="relative flex h-20 w-20 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs">
      {src ? (
        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          title="查看大图"
        >
          <img
            className="h-20 w-20 rounded-lg object-cover"
            src={src}
            alt="任务图片"
          />
        </a>
      ) : failed ? (
        "加载失败"
      ) : (
        "加载中"
      )}
      <button
        type="button"
        aria-label="移除图片"
        className="absolute -right-1 -top-1 h-5 w-5 rounded-full bg-slate-700 text-sm text-white"
        onClick={remove}
      >
        ×
      </button>
    </div>
  )
}

export function usePlan(task?: Plan) {
  const [start, setStart] = useState(task?.start || "")
  const [finish, setFinish] = useState(task?.finish || "")
  const [images, setImages] = useState(task?.images || [])
  const [files, setFiles] = useState<Blob[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const count = images.length + files.length
  const invalid = !!(start && finish && start > finish)
  async function pick(list: File[]) {
    setError("")
    if (list.length + count > 5) return setError("每个任务最多添加 5 张图片。")
    setBusy(true)
    try {
      const next: Blob[] = []
      for (const file of list) next.push(await compress(file))
      setFiles((old) => old.concat(next))
    } catch (e) {
      setError(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "无法读取图片，请重新选择。",
      )
    } finally {
      setBusy(false)
    }
  }
  const input =
    "mt-1.5 block w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-normal text-slate-700 focus:outline-indigo-500"
  const fields = (
    <div className="mt-4 space-y-4 text-xs font-medium text-slate-600">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="min-w-0">
          预计开始时间
          <input
            className={input}
            type="datetime-local"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label className="min-w-0">
          预计完成时间
          <input
            className={input}
            type="datetime-local"
            min={start || undefined}
            value={finish}
            onChange={(e) => setFinish(e.target.value)}
          />
        </label>
      </div>
      {invalid && (
        <p role="alert" className="text-red-600">
          预计完成时间不能早于开始时间。
        </p>
      )}
      <div className="flex items-center justify-between">
        <span>任务图片 · {count}/5</span>
        <label className="cursor-pointer rounded-lg bg-indigo-50 px-3 py-2 text-indigo-600 focus-within:ring-2">
          {busy ? "压缩中…" : count === 5 ? "已达上限" : "＋ 添加图片"}
          <input
            className="sr-only"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            disabled={busy || count === 5}
            onChange={(e) => {
              const list = Array.from(e.target.files || [])
              e.target.value = ""
              void pick(list)
            }}
          />
        </label>
      </div>
      {count > 0 && (
        <div className="flex flex-wrap gap-3">
          {images.map((path) => (
            <Picture
              key={path}
              source={path}
              remove={() => setImages(images.filter((x) => x !== path))}
            />
          ))}
          {files.map((file, i) => (
            <Picture
              key={i}
              source={file}
              remove={() => setFiles(files.filter((x) => x !== file))}
            />
          ))}
        </div>
      )}
      <p className="font-normal text-slate-500">
        JPG、PNG、WebP，每张最多 10 MB。保存时上传压缩版。
      </p>
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
    </div>
  )
  return {
    fields,
    blocked: busy || invalid,
    draft: { start, finish, images, files },
  }
}
