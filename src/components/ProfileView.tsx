import { useRef, useState } from 'react';
import {
  Check,
  ImagePlus,
  MapPin,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { UserAccount } from '../types/app';
import { ProfilePhoto } from './ProfilePhoto';

interface ProfileViewProps {
  user: UserAccount;
  onUserUpdated: (user: UserAccount) => void;
}

const PRESET_INTERESTS = [
  'Live Music',
  'Architecture',
  'Coffee',
  'Film',
  'Travel',
  'Cooking',
  'Art Galleries',
  'Hiking',
  'Vinyl Records',
  'Fitness',
  'Design',
  'Literature',
  'Photography',
  'Wine & Dining',
];

export function ProfileView({ user, onUserUpdated }: ProfileViewProps) {
  const [name, setName] = useState(user.name);
  const [gender, setGender] = useState(user.gender);
  const [location, setLocation] = useState(user.location);
  const [dob, setDob] = useState(user.dob);
  const [bio, setBio] = useState(user.bio);
  const [interests, setInterests] = useState<string[]>(user.interests);
  const [customInterest, setCustomInterest] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoBusy, setPhotoBusy] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function toggleInterest(tag: string) {
    setInterests((prev) =>
      prev.includes(tag)
        ? prev.filter((item) => item !== tag)
        : prev.length < 10
          ? [...prev, tag]
          : prev,
    );
  }

  function handleAddCustomInterest() {
    const clean = customInterest.trim();
    if (!clean || interests.includes(clean) || interests.length >= 10) return;
    setInterests((prev) => [...prev, clean.slice(0, 30)]);
    setCustomInterest('');
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.updateProfile({
        name,
        gender,
        location,
        dob,
        bio,
        interests,
      });
      onUserUpdated(res.user);
      setSuccess('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.uploadProfilePhoto(file, !user.avatarUrl);
      onUserUpdated(res.user);
      setSuccess('Photo uploaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSetPrimary(photoUrl: string) {
    setPhotoBusy(photoUrl);
    setError(null);
    try {
      const res = await api.updateProfile({ avatarUrl: photoUrl });
      onUserUpdated(res.user);
      setSuccess('Primary profile picture updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update primary photo.');
    } finally {
      setPhotoBusy(null);
    }
  }

  async function handleDeletePhoto(photoUrl: string) {
    setPhotoBusy(photoUrl);
    setError(null);
    try {
      const res = await api.deleteProfilePhoto(photoUrl);
      onUserUpdated(res.user);
      setSuccess('Photo removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete photo.');
    } finally {
      setPhotoBusy(null);
    }
  }

  return (
    <div className="space-y-8 animate-settle">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">
          My Profile
        </h1>
        <p className="text-sm text-[#6B6560] dark:text-[#9E9790]">
          Manage your photos, personal details, interests, and public appearance
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
        >
          <Check size={16} />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Live Profile Preview + Photo Manager */}
        <section className="lg:col-span-5 space-y-6">
          {/* Preview Card */}
          <div className="rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] overflow-hidden">
            <div className="relative aspect-[3/4] bg-[#EFECE7] dark:bg-[#1E1B1B]">
              <ProfilePhoto
                src={user.avatarUrl}
                alt={user.name}
                name={user.name}
                className="w-full h-full object-cover"
                iconSize={48}
              />
              <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-black/85 via-black/40 to-transparent text-white space-y-1.5">
                <h2 className="font-display text-2xl font-semibold">
                  {user.name}, {user.age}
                </h2>
                <p className="text-xs text-white/85 flex flex-wrap items-center gap-x-2">
                  <span>{user.gender}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} />
                    {user.privacy.showLocation ? user.location : 'Location hidden'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {user.privacy.showOnlineStatus ? 'Online' : 'Status hidden'}
                  </span>
                </p>
              </div>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-sm leading-relaxed">
                {user.bio || 'Add a short bio so matches know what makes you tick.'}
              </p>
              {user.interests.length > 0 && (
                <p className="text-xs text-[#6B6560] dark:text-[#9E9790]">
                  {user.interests.join(' · ')}
                </p>
              )}
            </div>
          </div>

          {/* Photo Gallery Uploader */}
          <div className="rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold">Profile Photos</h3>
                <p className="text-xs text-[#6B6560] dark:text-[#9E9790]">
                  {user.photos.length} of 6 photos uploaded
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={handlePhotoUpload}
              />
              <button
                type="button"
                disabled={uploading || user.photos.length >= 6}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] px-4 rounded-xl bg-[#D9385A] hover:bg-[#BE2A4A] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-45"
              >
                <ImagePlus size={15} />
                <span>{uploading ? 'Uploading...' : 'Add Photo'}</span>
              </button>
            </div>

            {user.photos.length === 0 ? (
              <p className="text-sm text-[#6B6560] dark:text-[#9E9790] py-4">
                Upload JPEG, PNG, or WebP portraits to appear with photos in Discover.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                {user.photos.map((photo) => {
                  const isPrimary = user.avatarUrl === photo;
                  const busy = photoBusy === photo;
                  return (
                    <div
                      key={photo}
                      className={`relative aspect-[3/4] rounded-2xl overflow-hidden border ${
                        isPrimary
                          ? 'border-[#D9385A] ring-2 ring-[#D9385A]/30'
                          : 'border-[#EAE6E1] dark:border-[#262322]'
                      }`}
                    >
                      <img
                        src={photo}
                        alt="Uploaded profile"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/75 to-transparent flex items-center justify-between gap-1">
                        <button
                          type="button"
                          disabled={busy || isPrimary}
                          onClick={() => handleSetPrimary(photo)}
                          className={`min-h-[32px] px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 ${
                            isPrimary
                              ? 'bg-[#D9385A] text-white'
                              : 'bg-black/50 text-white hover:bg-black/75'
                          }`}
                          title="Set as primary avatar"
                        >
                          <Star size={11} />
                          <span>{isPrimary ? 'Primary' : 'Set'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDeletePhoto(photo)}
                          className="min-h-[32px] min-w-[32px] rounded-lg bg-black/50 text-white hover:bg-red-600 flex items-center justify-center transition-colors"
                          aria-label="Delete photo"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right: Edit Personal Info Form */}
        <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] p-6 sm:p-8">
          <h2 className="text-lg font-semibold mb-6">Edit Personal Information</h2>

          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="prof-name" className="block text-sm font-medium">
                  Display Name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="prof-dob" className="block text-sm font-medium">
                  Date of Birth
                </label>
                <input
                  id="prof-dob"
                  type="date"
                  required
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="prof-gender" className="block text-sm font-medium">
                  Gender
                </label>
                <select
                  id="prof-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                >
                  <option value="Woman">Woman</option>
                  <option value="Man">Man</option>
                  <option value="Non-binary">Non-binary</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="prof-location" className="block text-sm font-medium">
                  City / Location
                </label>
                <input
                  id="prof-location"
                  type="text"
                  maxLength={80}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="prof-bio" className="block text-sm font-medium">
                  About Me
                </label>
                <span className="text-xs font-mono-tabular text-[#6B6560] dark:text-[#9E9790]">
                  {bio.length}/500
                </span>
              </div>
              <textarea
                id="prof-bio"
                rows={4}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share what you enjoy, what you're looking for, and a great conversation starter..."
                className="w-full rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  Interests &amp; Hobbies ({interests.length}/10)
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([...PRESET_INTERESTS, ...interests])).map((tag) => {
                  const active = interests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterest(tag)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors ${
                        active
                          ? 'bg-[#D9385A] border-[#D9385A] text-white'
                          : 'bg-[#FAF9F7] dark:bg-[#0D0C0C] border-[#EAE6E1] dark:border-[#262322] text-[#6B6560] dark:text-[#9E9790] hover:text-[#161412] dark:hover:text-[#F5F2EE]'
                      }`}
                    >
                      <span>{tag}</span>
                      {active && <X size={12} />}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={customInterest}
                  onChange={(e) => setCustomInterest(e.target.value)}
                  maxLength={30}
                  placeholder="Add custom interest..."
                  className="flex-1 min-h-[42px] rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomInterest}
                  disabled={!customInterest.trim() || interests.length >= 10}
                  className="min-h-[42px] px-4 rounded-xl border border-[#EAE6E1] dark:border-[#262322] text-sm font-medium flex items-center gap-1.5 hover:bg-[#F4F1ED] dark:hover:bg-[#1E1B1B] disabled:opacity-45"
                >
                  <Plus size={15} />
                  <span>Add</span>
                </button>
              </div>
            </div>

            <div className="pt-3 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-[#D9385A] to-[#EA580C] text-white text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-50"
              >
                {saving ? 'Saving Changes...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
