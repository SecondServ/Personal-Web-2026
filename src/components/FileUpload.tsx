'use client';

import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, X, FileText, Image, CheckCircle2 } from 'lucide-react';
import type { TaggedFile } from '@/lib/types';
import { DEFAULT_FILE_TAGS } from '@/lib/types';
import { getNumberColor } from '@/lib/utils';

interface Props {
  files: TaggedFile[];
  onChange: (files: TaggedFile[]) => void;
  nextNumber: () => number;   // called once per file added, returns next stable number
}

const ACCEPTED = {
  'application/pdf':  ['.pdf'],
  'image/jpeg':       ['.jpg', '.jpeg'],
  'image/png':        ['.png'],
  'image/webp':       ['.webp'],
  'text/plain':       ['.txt'],
  'text/markdown':    ['.md'],
};

function TagSelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (tag: string) => void;
}) {
  const isCustom = value !== '' && !DEFAULT_FILE_TAGS.includes(value as typeof DEFAULT_FILE_TAGS[number]);
  const [showCustom, setShowCustom] = useState(isCustom);

  const select = (tag: string) => {
    setShowCustom(false);
    onChange(tag);
  };

  const openCustom = () => {
    setShowCustom(true);
    onChange('');
  };

  return (
    <div className="space-y-1.5">
      <p className="text-xs text-gray-500">Label this document:</p>
      <div className="flex flex-wrap gap-1.5">
        {DEFAULT_FILE_TAGS.map(tag => (
          <button
            key={tag}
            type="button"
            onClick={() => select(tag)}
            className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
              value === tag && !showCustom
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400 hover:text-blue-600'
            }`}
          >
            {tag}
          </button>
        ))}
        <button
          type="button"
          onClick={openCustom}
          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
            showCustom
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-white text-gray-600 border-gray-300 hover:border-blue-400 hover:text-blue-600'
          }`}
        >
          Other…
        </button>
      </div>

      {showCustom && (
        <input
          autoFocus
          value={isCustom ? value : ''}
          onChange={e => onChange(e.target.value)}
          placeholder="e.g. LinkedIn export, project list…"
          className="w-full px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      )}
    </div>
  );
}

export default function FileUpload({ files, onChange, nextNumber }: Props) {
  const onDrop = useCallback(
    (accepted: File[]) => {
      const newFiles: TaggedFile[] = accepted.map(file => ({
        file,
        number: nextNumber(),
        tag: '',
        analyzed: false,
      }));
      onChange([...files, ...newFiles]);
    },
    [files, onChange, nextNumber],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED,
    multiple: true,
  });

  const remove = (number: number) =>
    onChange(files.filter(f => f.number !== number));

  const setTag = (number: number, tag: string) =>
    onChange(files.map(f => f.number === number ? { ...f, tag } : f));

  return (
    <div className="space-y-3">
      {/* Drop zone */}
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
          isDragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-gray-400'
        }`}
      >
        <input {...getInputProps()} />
        <Upload className="w-7 h-7 text-gray-400 mx-auto mb-2" />
        <p className="text-sm text-gray-600">
          {isDragActive ? 'Drop files here…' : 'Drag & drop files, or click to select'}
        </p>
        <p className="text-xs text-gray-400 mt-1">PDF, images, text files supported</p>
      </div>

      {/* File list */}
      {files.length > 0 && (
        <ul className="space-y-3">
          {files.map(tf => (
            <li
              key={tf.number}
              className={`border rounded-xl p-3 space-y-2.5 transition-colors ${
                tf.analyzed
                  ? 'border-green-200 bg-green-50'
                  : 'border-gray-200 bg-white'
              }`}
            >
              {/* File row */}
              <div className="flex items-center gap-2">
                {/* Number badge */}
                {(() => {
                  const { bg, border, color } = getNumberColor(tf.number);
                  return (
                    <span
                      className="shrink-0 w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center"
                      style={{ backgroundColor: bg, border: `1.5px solid ${border}`, color }}
                    >
                      {tf.number}
                    </span>
                  );
                })()}

                {tf.file.type.startsWith('image/') ? (
                  <Image className={`w-4 h-4 shrink-0 ${tf.analyzed ? 'text-green-400' : 'text-gray-400'}`} />
                ) : (
                  <FileText className={`w-4 h-4 shrink-0 ${tf.analyzed ? 'text-green-400' : 'text-gray-400'}`} />
                )}

                <span className={`flex-1 truncate text-sm ${tf.analyzed ? 'text-gray-400' : 'text-gray-700'}`}>
                  {tf.file.name}
                </span>

                {tf.analyzed && (
                  <span className="flex items-center gap-1 text-xs text-green-600 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Analyzed
                  </span>
                )}

                <span className="text-xs text-gray-400 shrink-0">
                  {(tf.file.size / 1024).toFixed(0)} KB
                </span>

                <button
                  onClick={() => remove(tf.number)}
                  className="text-gray-400 hover:text-red-500 transition-colors shrink-0"
                  title="Remove"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tag selector — hide for already-analyzed files */}
              {!tf.analyzed && (
                <TagSelector value={tf.tag} onChange={tag => setTag(tf.number, tag)} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
