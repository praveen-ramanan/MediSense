"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ImageUp, X } from "lucide-react";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function validateImage(file: File): string | null {
  if (!file.type.startsWith("image/")) return "Please choose an image file (JPG, PNG or similar).";
  if (file.size > MAX_IMAGE_BYTES) return "That image is larger than 10 MB. Try a smaller photo.";
  return null;
}

export function ImageDropzone({
  file,
  onFile,
  onError,
}: {
  file: File | null;
  onFile: (file: File | null) => void;
  onError: (message: string | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  // Free the object URL when the file changes or the component unmounts.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function accept(candidate: File | undefined) {
    if (!candidate) return;
    const problem = validateImage(candidate);
    onError(problem);
    onFile(problem ? null : candidate);
  }

  if (file && preview) {
    return (
      <div className="flex items-center gap-4 rounded-xl border border-teal-200 bg-teal-50/60 p-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={preview} alt="Prescription preview" className="h-24 w-24 rounded-lg object-cover ring-1 ring-teal-200" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-800">{file.name}</p>
          <p className="text-xs text-slate-500">{(file.size / 1024).toFixed(0)} KB · ready to scan</p>
        </div>
        <button
          type="button"
          onClick={() => onFile(null)}
          aria-label="Remove image"
          className="rounded-full p-1.5 text-slate-500 hover:bg-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        accept(e.dataTransfer.files?.[0]);
      }}
      className={`flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition ${
        dragging ? "border-indigo-400 bg-indigo-50" : "border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-indigo-50/40"
      }`}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-400 to-violet-500 text-white shadow">
        <ImageUp className="h-6 w-6" />
      </span>
      <span className="text-sm font-semibold text-slate-700">Drop a prescription photo here</span>
      <span className="text-xs text-slate-500">or click to browse · JPG or PNG up to 10 MB</span>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        data-testid="prescription-file"
        onChange={(e) => accept(e.target.files?.[0])}
      />
    </button>
  );
}
