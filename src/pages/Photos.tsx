import { useState, useRef, useEffect } from 'react';
import { Upload, X, Users, MapPin, Calendar, BookOpen, Trash2, CheckCircle, AlertCircle, ImagePlus } from 'lucide-react';
import Layout from '@/components/Layout';
import PhotoCard from '@/components/PhotoCard';
import { useStore } from '@/store/useStore';
import type { Photo } from '@/types';

interface PhotoFormData {
  title: string;
  people: string;
  location: string;
  year: string;
  story: string;
  dataUrl: string;
}

interface PendingPhoto {
  id: string;
  fileName: string;
  dataUrl: string;
  title: string;
  year: string;
  size: number;
}

interface BatchResult {
  successCount: number;
  failures: { id: string; fileName: string; reason: string }[];
}

const initialForm: PhotoFormData = {
  title: '',
  people: '',
  location: '',
  year: '',
  story: '',
  dataUrl: '',
};

const MAX_FILE_SIZE_MB = 3;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

export default function Photos() {
  const { photos, addPhoto, updatePhoto, deletePhoto } = useStore();
  const [showModal, setShowModal] = useState(false);
  const [editingPhoto, setEditingPhoto] = useState<Photo | null>(null);
  const [formData, setFormData] = useState<PhotoFormData>(initialForm);

  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const batchFileInputRef = useRef<HTMLInputElement>(null);
  const singleFileInputRef = useRef<HTMLInputElement>(null);

  const readFileAsDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleBatchFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newPending: PendingPhoto[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file.type.startsWith('image/')) continue;

      try {
        const dataUrl = await readFileAsDataUrl(file);
        const tempId = `pending_${Date.now()}_${i}`;
        newPending.push({
          id: tempId,
          fileName: file.name,
          dataUrl,
          title: '',
          year: '',
          size: file.size,
        });
      } catch (err) {
        console.warn('Failed to read file:', file.name, err);
      }
    }

    if (newPending.length > 0) {
      if (pendingPhotos.length > 0) {
        setPendingPhotos((prev) => [...prev, ...newPending]);
      } else {
        setPendingPhotos(newPending);
      }
      setBatchResult(null);
      setShowBatchModal(true);
    }

    if (batchFileInputRef.current) {
      batchFileInputRef.current.value = '';
    }
  };

  const handleSingleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setFormData((prev) => ({ ...prev, dataUrl }));
    } catch (err) {
      console.warn('Failed to read file:', file.name, err);
    }

    if (singleFileInputRef.current) {
      singleFileInputRef.current.value = '';
    }
  };

  const updatePendingPhoto = (id: string, updates: Partial<PendingPhoto>) => {
    setPendingPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...updates } : p))
    );
  };

  const removePendingPhoto = (id: string) => {
    setPendingPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const addMorePhotos = () => {
    batchFileInputRef.current?.click();
  };

  const handleBatchSubmit = async () => {
    if (pendingPhotos.length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    const successes: string[] = [];
    const failures: { id: string; fileName: string; reason: string }[] = [];

    for (const photo of pendingPhotos) {
      const title = photo.title.trim() || photo.fileName.replace(/\.[^.]+$/, '');

      const success = addPhoto({
        dataUrl: photo.dataUrl,
        title,
        people: '',
        location: '',
        year: photo.year,
        story: '',
      });

      if (success) {
        successes.push(photo.id);
      } else {
        failures.push({
          id: photo.id,
          fileName: photo.fileName,
          reason: '存储空间不足，照片过大无法保存',
        });
      }
    }

    setBatchResult({
      successCount: successes.length,
      failures,
    });

    const remaining = pendingPhotos.filter((p) =>
      failures.some((f) => f.id === p.id)
    );
    setPendingPhotos(remaining);
    setIsSubmitting(false);
  };

  const closeBatchModal = () => {
    if (isSubmitting) return;
    if (pendingPhotos.length > 0 && !batchResult) {
      if (!confirm('确定要取消吗？已填写的信息将会丢失。')) {
        return;
      }
    }
    setShowBatchModal(false);
    setPendingPhotos([]);
    setBatchResult(null);
  };

  const handleUploadClick = () => {
    batchFileInputRef.current?.click();
  };

  const handleSingleUploadClick = () => {
    singleFileInputRef.current?.click();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showBatchModal && !isSubmitting) {
        closeBatchModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showBatchModal, isSubmitting]);

  const openAddModal = () => {
    setEditingPhoto(null);
    setFormData(initialForm);
    setShowModal(true);
  };

  const openEditModal = (photo: Photo) => {
    setEditingPhoto(photo);
    setFormData({
      title: photo.title,
      people: photo.people,
      location: photo.location,
      year: photo.year,
      story: photo.story,
      dataUrl: photo.dataUrl,
    });
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.dataUrl) return;

    if (editingPhoto) {
      updatePhoto(editingPhoto.id, {
        ...formData,
      });
    } else {
      addPhoto({
        ...formData,
      });
    }

    setShowModal(false);
    setFormData(initialForm);
    if (singleFileInputRef.current) {
      singleFileInputRef.current.value = '';
    }
  };

  const handleDelete = (id: string) => {
    if (confirm('确定要删除这张照片吗？')) {
      deletePhoto(id);
      setShowModal(false);
    }
  };

  return (
    <Layout title="照片配文">
      <div className="container mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <h1 className="font-serif text-3xl md:text-4xl font-bold text-brown-900 mb-3">
            照片配文
          </h1>
          <p className="text-brown-500">为老照片添加故事，让影像不再沉默</p>
        </div>

        <div className="flex flex-col sm:flex-row justify-center gap-3 mb-10">
          <button
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-rose-500 to-pink-500 text-white rounded-xl font-medium shadow-md hover:shadow-lg hover:from-rose-600 hover:to-pink-600 transition-all"
          >
            <Upload className="w-5 h-5" />
            单张上传
          </button>
          <button
            onClick={handleUploadClick}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-white text-brown-700 rounded-xl font-medium shadow-md hover:shadow-lg border border-brown-200 hover:border-brown-300 transition-all"
          >
            <ImagePlus className="w-5 h-5" />
            批量上传
          </button>
        </div>

        {photos.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-24 h-24 bg-brown-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <BookOpen className="w-12 h-12 text-brown-300" />
            </div>
            <p className="text-brown-400 mb-2">还没有上传照片</p>
            <p className="text-brown-300 text-sm">点击上方按钮，上传第一张有故事的老照片</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
            {photos.map((photo) => (
              <PhotoCard
                key={photo.id}
                photo={photo}
                onClick={() => openEditModal(photo)}
              />
            ))}
          </div>
        )}
      </div>

      <input
        ref={batchFileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleBatchFileChange}
        className="hidden"
      />
      <input
        ref={singleFileInputRef}
        type="file"
        accept="image/*"
        onChange={handleSingleFileChange}
        className="hidden"
      />

      {showBatchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-paper rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl animate-slide-up">
            <div className="flex items-center justify-between px-6 py-5 border-b border-brown-100">
              <div>
                <h3 className="font-serif text-xl font-semibold text-brown-800">
                  批量上传照片
                </h3>
                <p className="text-sm text-brown-400 mt-1">
                  共 {pendingPhotos.length} 张照片，快速填写标题和年份后提交
                </p>
              </div>
              <button
                onClick={closeBatchModal}
                disabled={isSubmitting}
                className="p-2 -mr-2 rounded-lg hover:bg-brown-100 text-brown-400 transition-colors disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {batchResult && (
              <div className="mx-6 mt-4 p-4 rounded-xl bg-brown-50 border border-brown-200">
                {batchResult.successCount > 0 && (
                  <div className="flex items-center gap-2 text-emerald-600 mb-2">
                    <CheckCircle className="w-5 h-5" />
                    <span className="font-medium">{batchResult.successCount} 张照片保存成功</span>
                  </div>
                )}
                {batchResult.failures.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 text-red-500 mb-2">
                      <AlertCircle className="w-5 h-5" />
                      <span className="font-medium">{batchResult.failures.length} 张照片保存失败</span>
                    </div>
                    <ul className="text-sm text-brown-500 space-y-1">
                      {batchResult.failures.map((f) => (
                        <li key={f.id} className="flex gap-2">
                          <span className="text-brown-600">{f.fileName}</span>
                          <span>— {f.reason}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-brown-400 mt-2">
                      失败的照片仍在下方，您可以删除后重试，或关闭窗口结束上传。
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6">
              {pendingPhotos.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-brown-400">
                  <CheckCircle className="w-16 h-16 mb-3 text-emerald-400" />
                  <p className="font-medium text-brown-600">全部照片已处理完成</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {pendingPhotos.map((photo, index) => (
                    <div
                      key={photo.id}
                      className="bg-white rounded-2xl overflow-hidden border border-brown-200 shadow-sm"
                    >
                      <div className="relative aspect-square bg-brown-50">
                        <img
                          src={photo.dataUrl}
                          alt={photo.fileName}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2 left-2 px-2 py-0.5 bg-brown-900/70 text-white text-xs rounded-md">
                          #{index + 1}
                        </div>
                        <button
                          type="button"
                          onClick={() => removePendingPhoto(photo.id)}
                          disabled={isSubmitting}
                          className="absolute top-2 right-2 p-1.5 bg-red-500/90 text-white rounded-lg hover:bg-red-600 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        {photo.size > MAX_FILE_SIZE_BYTES && (
                          <div className="absolute bottom-2 left-2 right-2 px-2 py-1 bg-amber-500/90 text-white text-xs rounded-md flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>文件较大 ({formatFileSize(photo.size)})</span>
                          </div>
                        )}
                      </div>
                      <div className="p-3 space-y-2">
                        <div>
                          <label className="block text-xs font-medium text-brown-600 mb-1">
                            标题
                          </label>
                          <input
                            type="text"
                            placeholder={photo.fileName.replace(/\.[^.]+$/, '')}
                            value={photo.title}
                            onChange={(e) =>
                              updatePendingPhoto(photo.id, { title: e.target.value })
                            }
                            disabled={isSubmitting}
                            className="w-full px-3 py-1.5 text-sm rounded-lg border border-brown-200 text-brown-700 bg-white focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-transparent disabled:bg-brown-50 disabled:text-brown-400"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-brown-600 mb-1">
                            <Calendar className="w-3.5 h-3.5 inline mr-1" />
                            年份
                          </label>
                          <input
                            type="text"
                            placeholder="如：1990"
                            value={photo.year}
                            onChange={(e) =>
                              updatePendingPhoto(photo.id, { year: e.target.value })
                            }
                            disabled={isSubmitting}
                            className="w-full px-3 py-1.5 text-sm rounded-lg border border-brown-200 text-brown-700 bg-white focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-transparent disabled:bg-brown-50 disabled:text-brown-400"
                          />
                        </div>
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={addMorePhotos}
                    disabled={isSubmitting}
                    className="aspect-square bg-brown-50 rounded-2xl border-2 border-dashed border-brown-200 flex flex-col items-center justify-center gap-2 text-brown-400 hover:bg-brown-100 hover:border-brown-300 transition-colors disabled:opacity-50"
                  >
                    <ImagePlus className="w-8 h-8" />
                    <span className="text-sm font-medium">添加更多</span>
                  </button>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-brown-100 flex items-center justify-between">
              <div className="text-sm text-brown-400">
                {pendingPhotos.length > 0
                  ? `已选择 ${pendingPhotos.length} 张照片`
                  : ''}
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={closeBatchModal}
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl border border-brown-200 text-brown-600 font-medium hover:bg-brown-50 transition-colors disabled:opacity-50"
                >
                  {batchResult ? '关闭' : '取消'}
                </button>
                {pendingPhotos.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBatchSubmit}
                    disabled={isSubmitting}
                    className="px-5 py-2.5 rounded-xl bg-brown-500 text-white font-medium hover:bg-brown-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSubmitting ? '保存中...' : `保存全部 (${pendingPhotos.length})`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-paper rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl animate-slide-up">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-serif text-xl font-semibold text-brown-800">
                  {editingPhoto ? '编辑照片信息' : '添加照片故事'}
                </h3>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-2 -mr-2 rounded-lg hover:bg-brown-100 text-brown-400 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {!formData.dataUrl ? (
                  <div
                    onClick={handleSingleUploadClick}
                    className="w-full aspect-video bg-brown-50 rounded-2xl border-2 border-dashed border-brown-200 flex flex-col items-center justify-center cursor-pointer hover:bg-brown-100 transition-colors"
                  >
                    <Upload className="w-12 h-12 text-brown-300 mb-3" />
                    <p className="text-brown-500 font-medium">点击上传照片</p>
                    <p className="text-brown-300 text-sm mt-1">支持 JPG、PNG 格式</p>
                  </div>
                ) : (
                  <div className="relative">
                    <img
                      src={formData.dataUrl}
                      alt="预览"
                      className="w-full max-h-64 object-contain rounded-xl bg-brown-50"
                    />
                    <button
                      type="button"
                      onClick={handleSingleUploadClick}
                      className="absolute top-3 right-3 px-3 py-1.5 bg-brown-900/70 backdrop-blur-sm text-white text-xs font-medium rounded-full hover:bg-brown-900 transition-colors"
                    >
                      重新上传
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-brown-700 mb-1.5">
                    照片标题
                  </label>
                  <input
                    type="text"
                    placeholder="给这张照片起个名字"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-brown-200 text-brown-700 bg-white focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-transparent"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-brown-700 mb-1.5">
                      <Users className="w-4 h-4 inline mr-1" />
                      人物
                    </label>
                    <input
                      type="text"
                      placeholder="照片中的人"
                      value={formData.people}
                      onChange={(e) => setFormData({ ...formData, people: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-brown-200 text-brown-700 bg-white focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-brown-700 mb-1.5">
                      <Calendar className="w-4 h-4 inline mr-1" />
                      年份
                    </label>
                    <input
                      type="text"
                      placeholder="如：1990"
                      value={formData.year}
                      onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-brown-200 text-brown-700 bg-white focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-transparent"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-brown-700 mb-1.5">
                    <MapPin className="w-4 h-4 inline mr-1" />
                    地点
                  </label>
                  <input
                    type="text"
                    placeholder="拍摄地点"
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl border border-brown-200 text-brown-700 bg-white focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-brown-700 mb-1.5">
                    照片背后的故事
                  </label>
                  <textarea
                    rows={4}
                    placeholder="记录这张照片背后的故事..."
                    value={formData.story}
                    onChange={(e) => setFormData({ ...formData, story: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-brown-200 text-brown-700 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-brown-300 focus:border-transparent leading-relaxed"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  {editingPhoto && (
                    <button
                      type="button"
                      onClick={() => handleDelete(editingPhoto.id)}
                      className="px-4 py-3 rounded-xl border border-red-200 text-red-500 font-medium hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="flex-1 px-4 py-3 rounded-xl border border-brown-200 text-brown-600 font-medium hover:bg-brown-50 transition-colors"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={!formData.dataUrl}
                    className="flex-1 px-4 py-3 rounded-xl bg-brown-500 text-white font-medium hover:bg-brown-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {editingPhoto ? '保存修改' : '保存照片'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
