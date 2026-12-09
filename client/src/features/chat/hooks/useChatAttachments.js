import { useState } from "react";

export const MAX_IMAGES = 3;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export function useChatAttachments({ uploadDocument, uploadStatus }) {
  const [attachedImages, setAttachedImages] = useState([]);
  const [webSearchMode, setWebSearchMode] = useState(false);
  const [imageGenMode, setImageGenMode] = useState(false);
  const [pdfGenMode, setPdfGenMode] = useState(false);
  const [attachmentError, setAttachmentError] = useState("");
  const [uploadingFileName, setUploadingFileName] = useState("");

  const clearAttachmentError = () => setAttachmentError("");

  const removeAttachedImage = (index) => {
    setAttachedImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || uploadStatus === "loading") return;

    setAttachmentError("");
    setUploadingFileName(file.name);
    try {
      await uploadDocument(file);
    } catch {
      // error is displayed in error banner via Redux state
    } finally {
      setUploadingFileName("");
    }
  };

  const addImageFiles = async (files) => {
    if (!files?.length) return;
    setAttachmentError("");

    const remaining = MAX_IMAGES - attachedImages.length;
    if (remaining <= 0) {
      setAttachmentError(
        `You can attach up to ${MAX_IMAGES} images per message.`,
      );
      return;
    }

    const picked = files.slice(0, remaining);
    const nextImages = [];

    for (const file of picked) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        setAttachmentError(
          "Only PNG, JPEG, WEBP, and GIF images are supported.",
        );
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setAttachmentError(`${file.name} exceeds the 5 MB image limit.`);
        continue;
      }
      const dataUrl = await readFileAsDataUrl(file);
      nextImages.push({
        dataUrl,
        mimeType: file.type,
        name: file.name || "pasted-image.png",
      });
    }

    if (nextImages.length > 0) {
      setAttachedImages((prev) => [...prev, ...nextImages].slice(0, MAX_IMAGES));
    }
  };

  const handleImageChange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    await addImageFiles(files);
  };

  const handlePaste = async (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = items
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (imageFiles.length > 0) {
      e.preventDefault();
      await addImageFiles(imageFiles);
    }
  };

  return {
    attachedImages,
    setAttachedImages,
    removeAttachedImage,
    webSearchMode,
    setWebSearchMode,
    imageGenMode,
    setImageGenMode,
    pdfGenMode,
    setPdfGenMode,
    attachmentError,
    setAttachmentError,
    clearAttachmentError,
    uploadingFileName,
    handleFileChange,
    handleImageChange,
    handlePaste,
  };
}
