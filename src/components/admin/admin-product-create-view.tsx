"use client";

import { useState, useRef, ChangeEvent, FormEvent } from "react";
import Image from "next/image";

interface ImagePreview {
  id: string;
  url: string;
  name: string;
}

export function AdminProductCreateView() {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [collection, setCollection] = useState("kitchen");
  const [priceInr, setPriceInr] = useState("1450");
  const [quantity, setQuantity] = useState("15");
  const [material, setMaterial] = useState("Stoneware / Natural");
  const [origin, setOrigin] = useState("India");

  // Multi-image management
  const [images, setImages] = useState<ImagePreview[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // File input refs for Camera & Gallery
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleImageFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      // Validate file type
      if (!file.type.startsWith("image/")) {
        setNotification({ type: "error", message: `File ${file.name} is not a supported image.` });
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        if (e.target?.result) {
          const newImage: ImagePreview = {
            id: `img-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            url: e.target.result as string,
            name: file.name,
          };
          setImages((prev) => [...prev, newImage]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const removeImage = (id: string) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) {
      setNotification({ type: "error", message: "Product name and description are required." });
      return;
    }

    const priceNumber = parseFloat(priceInr);
    const qtyNumber = parseInt(quantity, 10);

    if (isNaN(priceNumber) || priceNumber <= 0) {
      setNotification({ type: "error", message: "Please enter a valid price." });
      return;
    }

    if (isNaN(qtyNumber) || qtyNumber < 0) {
      setNotification({ type: "error", message: "Please enter a valid stock quantity." });
      return;
    }

    setIsSubmitting(true);
    setNotification(null);

    const priceMinor = Math.round(priceNumber * 100);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

    const payload = {
      action: "create",
      product: {
        name,
        slug,
        description,
        collectionSlugs: [collection],
        specifications: {
          Material: material,
          Origin: origin,
        },
        images: images.length > 0
          ? images.map((img) => ({ src: img.url, alt: name }))
          : [{ src: "/store/hero.svg", alt: name }],
        variants: [
          {
            id: `var-${Date.now()}`,
            sku: `CG-${slug.toUpperCase()}-01`,
            name: "Standard",
            options: { Option: "Standard" },
            priceMinor,
            currency: "INR",
            stockQuantity: qtyNumber,
            image: images[0]?.url || "/store/hero.svg",
            altText: name,
          },
        ],
      },
    };

    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || "Failed to create product");
      }

      setNotification({
        type: "success",
        message: `Product "${name}" added to catalogue with ${qtyNumber} units @ ₹${priceNumber.toLocaleString("en-IN")}.`,
      });

      // Reset form
      setName("");
      setDescription("");
      setPriceInr("1450");
      setQuantity("15");
      setImages([]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An unexpected error occurred.";
      setNotification({ type: "error", message: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--rust)]">Catalogue Admin</p>
        <h1 className="font-serif text-3xl sm:text-4xl tracking-tight text-stone-900 mt-1">Add New Item</h1>
        <p className="mt-2 text-xs text-stone-600">
          Upload items with multiple product photos directly using your camera or photo gallery, specify initial inventory, and configure price.
        </p>
      </div>

      {notification && (
        <div
          role="alert"
          className={`p-4 rounded-lg text-xs font-medium ${
            notification.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          {notification.message}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 bg-white p-6 md:p-8 border border-stone-200 rounded-xl shadow-xs">
        {/* Basic Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label htmlFor="prod-name" className="block text-xs font-semibold text-stone-800 uppercase tracking-wider">
              Product Name *
            </label>
            <input
              id="prod-name"
              type="text"
              required
              placeholder="e.g. Stoneware Serving Bowl"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="prod-collection" className="block text-xs font-semibold text-stone-800 uppercase tracking-wider">
              Collection
            </label>
            <select
              id="prod-collection"
              value={collection}
              onChange={(e) => setCollection(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-stone-900 bg-white"
            >
              <option value="kitchen">The Kitchen</option>
              <option value="carry">Everyday Carry</option>
              <option value="linen">Quiet Linen</option>
            </select>
          </div>
        </div>

        {/* Price & Quantity */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 p-4 bg-stone-50 rounded-lg border border-stone-200/80">
          <div className="space-y-2">
            <label htmlFor="prod-price" className="block text-xs font-semibold text-stone-800 uppercase tracking-wider">
              Price (₹ INR) *
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-500 font-mono text-sm">₹</span>
              <input
                id="prod-price"
                type="number"
                min="1"
                step="any"
                required
                placeholder="1450"
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
                className="w-full pl-8 pr-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white focus:outline-hidden focus:ring-2 focus:ring-stone-900"
              />
            </div>
            <p className="text-[11px] text-stone-500">Tax inclusive pricing</p>
          </div>

          <div className="space-y-2">
            <label htmlFor="prod-qty" className="block text-xs font-semibold text-stone-800 uppercase tracking-wider">
              Initial Quantity In Stock *
            </label>
            <input
              id="prod-qty"
              type="number"
              min="0"
              step="1"
              required
              placeholder="15"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
            <p className="text-[11px] text-stone-500">Available immediately in warehouse ledger</p>
          </div>
        </div>

        {/* Description */}
        <div className="space-y-2">
          <label htmlFor="prod-desc" className="block text-xs font-semibold text-stone-800 uppercase tracking-wider">
            Description *
          </label>
          <textarea
            id="prod-desc"
            required
            rows={3}
            placeholder="Describe the craft, material qualities, and everyday function..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-stone-900"
          />
        </div>

        {/* Specifications */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label htmlFor="prod-mat" className="block text-xs font-semibold text-stone-800 uppercase tracking-wider">
              Material Specification
            </label>
            <input
              id="prod-mat"
              type="text"
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="prod-org" className="block text-xs font-semibold text-stone-800 uppercase tracking-wider">
              Origin
            </label>
            <input
              id="prod-org"
              type="text"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>
        </div>

        {/* Multiple Image Capture / Gallery Picker */}
        <div className="space-y-4 pt-4 border-t border-stone-200">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-stone-800 uppercase tracking-wider">Product Photos</p>
              <p className="text-xs text-stone-500">
                Snap from camera or choose multiple pictures from your gallery.
              </p>
            </div>

            {/* Hidden Inputs */}
            <input
              type="file"
              ref={galleryInputRef}
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e: ChangeEvent<HTMLInputElement>) => handleImageFiles(e.target.files)}
            />
            <input
              type="file"
              ref={cameraInputRef}
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e: ChangeEvent<HTMLInputElement>) => handleImageFiles(e.target.files)}
            />

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-md transition cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Snap Camera
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-md transition cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                Select Photos
              </button>
            </div>
          </div>

          {/* Photo Thumbnails Display */}
          {images.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 pt-2">
              {images.map((img, idx) => (
                <div key={img.id} className="relative aspect-square rounded-lg border border-stone-200 overflow-hidden group bg-stone-100">
                  <Image
                    src={img.url}
                    alt={`Preview ${idx + 1}`}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                  {idx === 0 && (
                    <span className="absolute bottom-1.5 left-1.5 bg-stone-900/80 text-white text-[9px] px-1.5 py-0.5 rounded font-mono">
                      Primary
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removeImage(img.id)}
                    aria-label={`Remove image ${idx + 1}`}
                    className="absolute top-1.5 right-1.5 bg-red-600 text-white w-6 h-6 rounded-full flex items-center justify-center opacity-90 hover:opacity-100 shadow-sm cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="border border-dashed border-stone-300 rounded-lg p-6 text-center text-xs text-stone-500 bg-stone-50/50">
              No photos attached yet. Take a snapshot with your device camera or pick from your device gallery.
            </div>
          )}
        </div>

        {/* Submit */}
        <div className="pt-4 flex items-center justify-end gap-3 border-t border-stone-200">
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-6 py-3 bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold uppercase tracking-wider rounded-lg transition shadow-sm cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? "Creating Item..." : "Publish Product & Set Stock"}
          </button>
        </div>
      </form>
    </div>
  );
}

