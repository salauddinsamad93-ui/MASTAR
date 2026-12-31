import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileJson,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { BD_LOCATIONS } from '../lib/bdLocations';
import { DEFAULT_MASTAR_BRAND_COLOR } from '../lib/branding';
import { getContrastTextColor, hexToRgba } from '../lib/colorUtils';
import { downloadCsv, downloadJson } from '../lib/csv';
import { compressImageToWebP, uploadOrEncodeWebP } from '../lib/imageCompressor';
import {
  deleteStorageFilesByUrls,
  formatSupabaseError,
  sendPlatformSupportMessage,
  supabase,
  updateSellerStore,
} from '../lib/supabase';
import {
  getProductImages,
  Language,
  normalizePhoneDigits,
  OrderRecord,
  ProductRecord,
  StoreRecord,
} from '../types/mastar';
import { WhiteSelectOption, WhiteSelectSheet } from './WhiteSelectSheet';

interface AccountProfileViewProps {
  store: StoreRecord;
  lang: Language;
  session: Session | null;
  products?: ProductRecord[];
  orders?: OrderRecord[];
  onStoreUpdated: (updated: StoreRecord) => void;
  onSignOut: () => void;
  onErrorToast?: (title: string, message: string) => void;
}

export function AccountProfileView({
  store,
  lang,
  session,
  products = [],
  orders = [],
  onStoreUpdated,
  onSignOut,
  onErrorToast,
}: AccountProfileViewProps) {
  const authUser = session?.user ?? null;
  const hasAuthSession = Boolean(authUser);
  const brandColor = store.primary_color || DEFAULT_MASTAR_BRAND_COLOR;
  const brandContrast = getContrastTextColor(brandColor);

  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [avatarUrl, setAvatarUrl] = useState<string>(store.owner_avatar_url || '');
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const [ownerName, setOwnerName] = useState<string>(store.owner_name || '');
  const [ownerEmail, setOwnerEmail] = useState<string>(
    store.owner_email || authUser?.email || ''
  );
  const [ownerPhone, setOwnerPhone] = useState<string>(
    store.owner_phone || authUser?.phone || ''
  );
  const [ownerAltPhone, setOwnerAltPhone] = useState<string>(store.owner_alt_phone || '');

  const [ownerDivision, setOwnerDivision] = useState<string>(store.owner_division || '');
  const [ownerDistrict, setOwnerDistrict] = useState<string>(store.owner_district || '');
  const [ownerAddress, setOwnerAddress] = useState<string>(store.owner_address || '');

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [emailVerificationNotice, setEmailVerificationNotice] = useState<string | null>(null);

  // Security & Password state (never persisted to stores or localStorage)
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [sendingResetEmail, setSendingResetEmail] = useState(false);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [securitySuccess, setSecuritySuccess] = useState<string | null>(null);

  // Sync local form state when switching stores
  useEffect(() => {
    setAvatarUrl(store.owner_avatar_url || '');
    setAvatarLoadFailed(false);
    setOwnerName(store.owner_name || '');
    setOwnerEmail(store.owner_email || authUser?.email || '');
    setOwnerPhone(store.owner_phone || authUser?.phone || '');
    setOwnerAltPhone(store.owner_alt_phone || '');
    setOwnerDivision(store.owner_division || '');
    setOwnerDistrict(store.owner_district || '');
    setOwnerAddress(store.owner_address || '');
  }, [store.id, authUser?.email, authUser?.phone]);

  // Verification status derived strictly from active Supabase Auth user
  const isEmailVerified = useMemo(() => {
    if (!authUser) return false;
    const confirmedAt =
      authUser.email_confirmed_at ||
      (authUser as { confirmed_at?: string | null }).confirmed_at;
    if (!confirmedAt) return false;
    const cleanInput = ownerEmail.trim().toLowerCase();
    const cleanAuth = (authUser.email || '').trim().toLowerCase();
    return Boolean(cleanInput && cleanAuth && cleanInput === cleanAuth);
  }, [authUser, ownerEmail]);

  const isPhoneVerified = useMemo(() => {
    if (!authUser || !authUser.phone_confirmed_at) return false;
    const cleanInput = normalizePhoneDigits(ownerPhone);
    const cleanAuth = normalizePhoneDigits(authUser.phone || '');
    return Boolean(cleanInput && cleanAuth && cleanInput === cleanAuth);
  }, [authUser, ownerPhone]);

  // Division & District WhiteSelectSheet options
  const divisionOptions: WhiteSelectOption[] = useMemo(
    () =>
      BD_LOCATIONS.map((div) => ({
        value: div.name,
        label: div.name,
        description:
          lang === 'bn'
            ? `${div.districts.length}টি জেলা`
            : `${div.districts.length} districts`,
      })),
    [lang]
  );

  const districtOptions: WhiteSelectOption[] = useMemo(() => {
    if (ownerDivision) {
      const divObj = BD_LOCATIONS.find(
        (d) => d.name.toLowerCase() === ownerDivision.trim().toLowerCase()
      );
      if (divObj) {
        return divObj.districts.map((dist) => ({
          value: dist.name,
          label: dist.name,
        }));
      }
    }
    return BD_LOCATIONS.flatMap((div) =>
      div.districts.map((dist) => ({
        value: dist.name,
        label: dist.name,
        meta: div.name,
      }))
    );
  }, [ownerDivision]);

  const handleDivisionChange = (nextDiv: string) => {
    setOwnerDivision(nextDiv);
    setProfileSuccess(null);
    const divObj = BD_LOCATIONS.find((d) => d.name === nextDiv);
    if (divObj && ownerDistrict) {
      const stillValid = divObj.districts.some((dist) => dist.name === ownerDistrict);
      if (!stillValid) setOwnerDistrict('');
    }
  };

  const handleDistrictChange = (nextDist: string) => {
    setOwnerDistrict(nextDist);
    setProfileSuccess(null);
    if (!ownerDivision) {
      const parentDiv = BD_LOCATIONS.find((div) =>
        div.districts.some((dist) => dist.name === nextDist)
      );
      if (parentDiv) setOwnerDivision(parentDiv.name);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setProfileError(null);
    setProfileSuccess(null);
    setAvatarBusy(true);
    const previousAvatarUrl = avatarUrl.trim();

    try {
      const compressed = await compressImageToWebP(file, {
        maxWidth: 512,
        maxHeight: 512,
        targetMaxKB: 75,
        initialQuality: 0.78,
      });
      const uploaded = await uploadOrEncodeWebP(compressed, store.id, 'avatars');

      const updated = await updateSellerStore(store.id, {
        owner_avatar_url: uploaded.url,
      });
      onStoreUpdated(updated);
      setAvatarLoadFailed(false);
      setAvatarUrl(updated.owner_avatar_url || uploaded.url);

      if (previousAvatarUrl && previousAvatarUrl !== uploaded.url) {
        await deleteStorageFilesByUrls([previousAvatarUrl]).catch(() => {});
      }

      setProfileSuccess(
        lang === 'bn'
          ? 'প্রোফাইল ছবি সফলভাবে আপডেট হয়েছে।'
          : 'Profile photo updated.'
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setProfileError(msg);
      onErrorToast?.(
        lang === 'bn' ? 'ছবি আপলোড ব্যর্থ হয়েছে' : 'Avatar Upload Failed',
        msg
      );
    } finally {
      setAvatarBusy(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    const previousAvatarUrl = avatarUrl.trim();
    if (!previousAvatarUrl) return;

    setProfileError(null);
    setProfileSuccess(null);
    setAvatarBusy(true);

    try {
      const updated = await updateSellerStore(store.id, {
        owner_avatar_url: null,
      });
      onStoreUpdated(updated);
      setAvatarUrl('');
      setAvatarLoadFailed(false);

      await deleteStorageFilesByUrls([previousAvatarUrl]).catch(() => {});

      setProfileSuccess(
        lang === 'bn' ? 'প্রোফাইল ছবি মুছে ফেলা হয়েছে।' : 'Profile photo removed.'
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setProfileError(msg);
      onErrorToast?.(
        lang === 'bn' ? 'ছবি মুছতে সমস্যা হয়েছে' : 'Could Not Remove Avatar',
        msg
      );
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setEmailVerificationNotice(null);

    const cleanName = ownerName.trim();
    const cleanEmail = ownerEmail.trim();
    const cleanPhone = ownerPhone.trim();
    const cleanAltPhone = ownerAltPhone.trim();
    const cleanDivision = ownerDivision.trim();
    const cleanDistrict = ownerDistrict.trim();
    const cleanAddress = ownerAddress.trim();

    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setProfileError(
        lang === 'bn'
          ? 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।'
          : 'Please enter a valid email address.'
      );
      return;
    }

    setSavingProfile(true);
    try {
      const authEmailChanged =
        Boolean(authUser) &&
        Boolean(cleanEmail) &&
        cleanEmail.toLowerCase() !== (authUser?.email || '').trim().toLowerCase();

      if (authEmailChanged) {
        const { error: authErr } = await supabase.auth.updateUser({
          email: cleanEmail,
        });
        if (authErr) {
          throw authErr;
        }
        setEmailVerificationNotice(
          lang === 'bn'
            ? `"${cleanEmail}" ঠিকানায় একটি কনফার্মেশন ইমেইল পাঠানো হয়েছে। ইমেইল পরিবর্তন নিশ্চিত করতে অনুগ্রহ করে ইনবক্সের লিংকে ক্লিক করুন।`
            : `A confirmation link has been sent to ${cleanEmail}. Please open your inbox and confirm to verify the new email address.`
        );
      }

      const updated = await updateSellerStore(store.id, {
        owner_avatar_url: avatarUrl.trim() || null,
        owner_name: cleanName || null,
        // Keep stores.owner_email aligned with confirmed auth email until user clicks confirmation link
        ...(authEmailChanged ? {} : { owner_email: cleanEmail || null }),
        owner_phone: cleanPhone || null,
        owner_alt_phone: cleanAltPhone || null,
        owner_division: cleanDivision || null,
        owner_district: cleanDistrict || null,
        owner_address: cleanAddress || null,
      });
      onStoreUpdated(updated);

      setProfileSuccess(
        lang === 'bn'
          ? 'আপনার ব্যক্তিগত প্রোফাইল তথ্য সফলভাবে সংরক্ষণ করা হয়েছে।'
          : 'Your private owner profile has been saved.'
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setProfileError(msg);
      onErrorToast?.(
        lang === 'bn' ? 'প্রোফাইল সংরক্ষণ ব্যর্থ হয়েছে' : 'Profile Save Failed',
        msg
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityError(null);
    setSecuritySuccess(null);

    if (!hasAuthSession) {
      setSecurityError(
        lang === 'bn'
          ? 'পাসওয়ার্ড পরিবর্তন করতে আপনার ইমেইল/পাসওয়ার্ড অ্যাকাউন্টে লগইন থাকা প্রয়োজন।'
          : 'Password changes require an active email/password sign-in session.'
      );
      return;
    }

    if (newPassword.length < 8) {
      setSecurityError(
        lang === 'bn'
          ? 'নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।'
          : 'New password must be at least 8 characters long.'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setSecurityError(
        lang === 'bn'
          ? 'নতুন পাসওয়ার্ড ও কনফার্ম পাসওয়ার্ড মিলছে না।'
          : 'New password and confirmation password do not match.'
      );
      return;
    }

    setUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) throw error;

      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setSecuritySuccess(
        lang === 'bn'
          ? 'আপনার অ্যাকাউন্টের পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।'
          : 'Your account password has been updated.'
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setSecurityError(msg);
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleSendResetEmail = async () => {
    setSecurityError(null);
    setSecuritySuccess(null);

    if (!hasAuthSession) {
      setSecurityError(
        lang === 'bn'
          ? 'পাসওয়ার্ড রিসেট ইমেইল পাঠাতে আপনার অ্যাকাউন্টে লগইন থাকা প্রয়োজন।'
          : 'Sending a password reset email requires an active account session.'
      );
      return;
    }

    const targetEmail = (authUser?.email || ownerEmail || '').trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setSecurityError(
        lang === 'bn'
          ? 'পাসওয়ার্ড রিসেট লিংক পাঠানোর জন্য একটি সঠিক ইমেইল ঠিকানা প্রয়োজন।'
          : 'A valid email address is required to send a password reset email.'
      );
      return;
    }

    setSendingResetEmail(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo:
          typeof window !== 'undefined' ? `${window.location.origin}/reset-password` : undefined,
      });
      if (error) throw error;

      setSecuritySuccess(
        lang === 'bn'
          ? `"${targetEmail}" ইমেইলে পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। অনুগ্রহ করে ইনবক্স চেক করুন।`
          : `Password reset email sent to ${targetEmail}. Please check your inbox.`
      );
    } catch (err) {
      const msg = formatSupabaseError(err, lang);
      setSecurityError(msg);
    } finally {
      setSendingResetEmail(false);
    }
  };

  const avatarInitials = useMemo(() => {
    const source = (ownerName || store.name || 'V').trim();
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  }, [ownerName, store.name]);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Page Title & Private Isolation Note */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: hexToRgba(brandColor, 0.12),
            color: brandColor,
          }}
        >
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="min-w-0 space-y-1">
          <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            {lang === 'bn' ? 'আমার অ্যাকাউন্ট ও প্রোফাইল' : 'Account & Profile'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            {lang === 'bn'
              ? 'এটি আপনার ব্যক্তিগত ও গোপন মালিক প্রোফাইল। এখানকার কোনো তথ্য আপনার পাবলিক অনলাইন দোকান বা কাস্টমারের কাছে দেখানো হবে না।'
              : 'Private seller account details for your workspace only. None of this information is ever displayed on your public storefront or shown to customers.'}
          </p>
        </div>
      </div>

      {/* Feedback Alerts */}
      {profileError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
          <span>{profileError}</span>
        </div>
      )}

      {emailVerificationNotice && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-200">
          <Mail className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" />
          <span>{emailVerificationNotice}</span>
        </div>
      )}

      {profileSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/70 flex items-start gap-2.5 text-sm text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          <span>{profileSuccess}</span>
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="space-y-5">
        {/* 1. Owner Avatar Card */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'প্রোফাইল ছবি (অ্যাভাটার)' : 'Owner Avatar'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'bn'
                  ? 'বর্গাকার ছবি স্বয়ংক্রিয়ভাবে অপ্টিমাইজ হয়ে সংরক্ষিত হবে'
                  : 'Square photo automatically compressed to WebP (512×512)'}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div
              className="w-20 h-20 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0 relative bg-slate-50 dark:bg-slate-800"
              style={
                !avatarUrl || avatarLoadFailed
                  ? { backgroundColor: brandColor, color: brandContrast }
                  : undefined
              }
            >
              {avatarUrl && !avatarLoadFailed ? (
                <img
                  src={avatarUrl}
                  alt={ownerName || 'Owner avatar'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarLoadFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display text-xl font-bold tracking-tight">
                  {avatarInitials}
                </span>
              )}
              {avatarBusy && (
                <div className="absolute inset-0 bg-slate-950/50 flex items-center justify-center text-white">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => avatarInputRef.current?.click()}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                <Camera className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                <span>
                  {avatarUrl
                    ? lang === 'bn'
                      ? 'ছবি পরিবর্তন করুন'
                      : 'Replace Photo'
                    : lang === 'bn'
                      ? 'ছবি আপলোড করুন'
                      : 'Upload Photo'}
                </span>
              </button>

              {avatarUrl && (
                <button
                  type="button"
                  disabled={avatarBusy}
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 dark:text-rose-300 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'মুছে ফেলুন' : 'Remove'}</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* 2. Personal Contact Card */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'ব্যক্তিগত যোগাযোগের তথ্য' : 'Personal Contact'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'মালিকের নাম, ভেরিফাইড ইমেইল ও ব্যক্তিগত মোবাইল নম্বর'
                  : 'Owner name, verified email, and private phone numbers'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="owner-full-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? 'পুরো নাম (Full Name)' : 'Full Name'}
              </label>
              <input
                id="owner-full-name"
                type="text"
                value={ownerName}
                onChange={(e) => {
                  setOwnerName(e.target.value);
                  setProfileSuccess(null);
                }}
                placeholder={lang === 'bn' ? 'যেমন: মো. আরিফুল ইসলাম' : 'e.g., Md. Ariful Islam'}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400"
              />
            </div>

            {/* Email Address + Status Badge */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="owner-email" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn' ? 'ইমেইল ঠিকানা' : 'Email Address'}
                </label>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                    isEmailVerified
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70'
                      : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70'
                  }`}
                >
                  {isEmailVerified ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <AlertCircle className="w-3 h-3" />
                  )}
                  <span>
                    {isEmailVerified
                      ? lang === 'bn'
                        ? 'ভেরিফাইড'
                        : 'Verified'
                      : lang === 'bn'
                        ? 'ভেরিফাইড নয়'
                        : 'Not Verified'}
                  </span>
                </span>
              </div>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="owner-email"
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => {
                    setOwnerEmail(e.target.value);
                    setProfileSuccess(null);
                  }}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400"
                />
              </div>
            </div>

            {/* Mobile Number + Status Badge */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="owner-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'}
                </label>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                    isPhoneVerified
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70'
                      : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70'
                  }`}
                >
                  {isPhoneVerified ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <AlertCircle className="w-3 h-3" />
                  )}
                  <span>
                    {isPhoneVerified
                      ? lang === 'bn'
                        ? 'ভেরিফাইড'
                        : 'Verified'
                      : lang === 'bn'
                        ? 'ভেরিফাইড নয়'
                        : 'Not Verified'}
                  </span>
                </span>
              </div>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="owner-phone"
                  type="tel"
                  value={ownerPhone}
                  onChange={(e) => {
                    setOwnerPhone(e.target.value);
                    setProfileSuccess(null);
                  }}
                  placeholder="01XXXXXXXXX"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400 font-mono"
                />
              </div>
            </div>

            {/* Alternative / Emergency Phone (optional) */}
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="owner-alt-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn'
                  ? 'বিকল্প / জরুরি মোবাইল নম্বর (ঐচ্ছিক)'
                  : 'Alternative / Emergency Phone (Optional)'}
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="owner-alt-phone"
                  type="tel"
                  value={ownerAltPhone}
                  onChange={(e) => {
                    setOwnerAltPhone(e.target.value);
                    setProfileSuccess(null);
                  }}
                  placeholder={lang === 'bn' ? 'যেমন: 01XXXXXXXXX' : 'e.g., 01XXXXXXXXX'}
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400 font-mono"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 3. Personal Address Card */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'ব্যক্তিগত ঠিকানা' : 'Personal Address'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'আপনার বিভাগ, জেলা ও ব্যক্তিগত ঠিকানা (কাস্টমারকে দেখানো হবে না)'
                  : 'Your division, district, and private residential address'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Division (WhiteSelectSheet) */}
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? 'বিভাগ (Division)' : 'Division'}
              </label>
              <WhiteSelectSheet
                value={ownerDivision}
                options={divisionOptions}
                onChange={handleDivisionChange}
                title={lang === 'bn' ? 'বিভাগ নির্বাচন করুন' : 'Select Division'}
                placeholder={lang === 'bn' ? 'বিভাগ বাছাই করুন' : 'Select division'}
                searchPlaceholder={lang === 'bn' ? 'বিভাগ খুঁজুন...' : 'Search division...'}
                lang={lang}
                ariaLabel={lang === 'bn' ? 'বিভাগ' : 'Division'}
              />
            </div>

            {/* District (WhiteSelectSheet) */}
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? 'জেলা (District)' : 'District'}
              </label>
              <WhiteSelectSheet
                value={ownerDistrict}
                options={districtOptions}
                onChange={handleDistrictChange}
                title={lang === 'bn' ? 'জেলা নির্বাচন করুন' : 'Select District'}
                placeholder={lang === 'bn' ? 'জেলা বাছাই করুন' : 'Select district'}
                searchPlaceholder={lang === 'bn' ? 'জেলা খুঁজুন...' : 'Search district...'}
                searchable
                lang={lang}
                ariaLabel={lang === 'bn' ? 'জেলা' : 'District'}
              />
            </div>

            {/* Full Personal Address */}
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="owner-address" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? 'সম্পূর্ণ ব্যক্তিগত ঠিকানা' : 'Full Personal Address'}
              </label>
              <textarea
                id="owner-address"
                rows={3}
                value={ownerAddress}
                onChange={(e) => {
                  setOwnerAddress(e.target.value);
                  setProfileSuccess(null);
                }}
                placeholder={
                  lang === 'bn'
                    ? 'বাসা নম্বর, রোড, এলাকা / থানা...'
                    : 'House/Holding no., road, area / upazila...'
                }
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400 resize-y"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              style={{
                backgroundColor: brandColor,
                color: brandContrast,
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold shadow-xs hover:brightness-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
            >
              {savingProfile ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>
                {savingProfile
                  ? lang === 'bn'
                    ? 'সংরক্ষণ হচ্ছে...'
                    : 'Saving Profile...'
                  : lang === 'bn'
                    ? 'প্রোফাইল সংরক্ষণ করুন'
                    : 'Save Profile'}
              </span>
            </button>
          </div>
        </section>
      </form>

      {/* 4. Security & Password Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'নিরাপত্তা ও পাসওয়ার্ড' : 'Security & Password'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'এনক্রিপ্টেড অথেন্টিকেশন দ্বারা সুরক্ষিত — পাসওয়ার্ড কখনো প্লেইন টেক্সটে সংরক্ষিত হয় না।'
                  : 'Secured by encrypted authentication — passwords are never stored in plain text.'}
              </p>
            </div>
          </div>

          {hasAuthSession && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 dark:text-rose-300 text-xs font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সাইন আউট' : 'Sign Out'}</span>
            </button>
          )}
        </div>

        {!hasAuthSession && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <span>
              {lang === 'bn'
                ? 'বর্তমানে কোনো সক্রিয় ইমেইল/পাসওয়ার্ড সেশন নেই। পাসওয়ার্ড পরিবর্তন বা রিসেট ইমেইল পাঠাতে আপনার অ্যাকাউন্ট দিয়ে সাইন ইন থাকতে হবে।'
                : 'No active email/password session is currently signed in. Password updates and reset emails require signing in with your merchant account.'}
            </span>
          </div>
        )}

        {securityError && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <span>{securityError}</span>
          </div>
        )}

        {securitySuccess && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/70 flex items-start gap-2.5 text-sm text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            <span>{securitySuccess}</span>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* New Password */}
            <div className="space-y-1.5">
              <label htmlFor="owner-new-password" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'bn' ? 'নতুন পাসওয়ার্ড (সর্বনিম্ন ৮ অক্ষর)' : 'New Password (min 8 chars)'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="owner-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setSecurityError(null);
                  }}
                  minLength={8}
                  autoComplete="new-password"
                  disabled={!hasAuthSession || updatingPassword}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400 disabled:bg-slate-50 dark:disabled:bg-slate-900 disabled:text-slate-400 dark:disabled:text-slate-600"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  disabled={!hasAuthSession}
                  aria-label={
                    showNewPassword
                      ? lang === 'bn'
                        ? 'পাসওয়ার্ড লুকান'
                        : 'Hide password'
                      : lang === 'bn'
                        ? 'পাসওয়ার্ড দেখুন'
                        : 'Show password'
                  }
                  className="w-9 h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 rounded-lg absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer disabled:opacity-40"
                >
                  {showNewPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Confirm Password */}
            <div className="space-y-1.5">
              <label
                htmlFor="owner-confirm-password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                {lang === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="owner-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setSecurityError(null);
                  }}
                  minLength={8}
                  autoComplete="new-password"
                  disabled={!hasAuthSession || updatingPassword}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-slate-400 disabled:bg-slate-50 dark:disabled:bg-slate-900 disabled:text-slate-400 dark:disabled:text-slate-600"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  disabled={!hasAuthSession}
                  aria-label={
                    showConfirmPassword
                      ? lang === 'bn'
                        ? 'পাসওয়ার্ড লুকান'
                        : 'Hide password'
                      : lang === 'bn'
                        ? 'পাসওয়ার্ড দেখুন'
                        : 'Show password'
                  }
                  className="w-9 h-9 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 rounded-lg absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer disabled:opacity-40"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              disabled={!hasAuthSession || sendingResetEmail}
              onClick={handleSendResetEmail}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {sendingResetEmail ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Mail className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              )}
              <span>
                {sendingResetEmail
                  ? lang === 'bn'
                    ? 'ইমেইল পাঠানো হচ্ছে...'
                    : 'Sending Reset Email...'
                  : lang === 'bn'
                    ? 'পাসওয়ার্ড রিসেট ইমেইল পাঠান'
                    : 'Send Password Reset Email'}
              </span>
            </button>

            <button
              type="submit"
              disabled={!hasAuthSession || updatingPassword}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-cta-bg hover:bg-cta-hover text-cta-fg text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {updatingPassword ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              <span>
                {updatingPassword
                  ? lang === 'bn'
                    ? 'আপডেট হচ্ছে...'
                    : 'Updating...'
                  : lang === 'bn'
                    ? 'পাসওয়ার্ড পরিবর্তন করুন'
                    : 'Change Password'}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* 5. Data Export & Portability (GDPR Best Practice) */}
      <DataExportAndDangerZone
        store={store}
        lang={lang}
        products={products}
        orders={orders}
        ownerEmail={authUser?.email || ownerEmail}
      />
    </div>
  );
}

function DataExportAndDangerZone({
  store,
  lang,
  products,
  orders,
  ownerEmail,
}: {
  store: StoreRecord;
  lang: Language;
  products: ProductRecord[];
  orders: OrderRecord[];
  ownerEmail: string;
}) {
  const isBn = lang === 'bn';
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteSent, setDeleteSent] = useState<'none' | 'logged' | 'mailto'>('none');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const customers = useMemo(() => {
    const map = new Map<
      string,
      { name: string; phone: string; address: string; orderCount: number; totalSpent: number }
    >();
    for (const o of orders) {
      const key = (o.customer_phone || o.customer_name || o.id).trim();
      const prev = map.get(key);
      if (prev) {
        prev.orderCount += 1;
        prev.totalSpent += Number(o.total_amount || 0);
      } else {
        map.set(key, {
          name: o.customer_name || '',
          phone: o.customer_phone || '',
          address:
            o.address_detail ||
            (typeof o.delivery_address === 'string' ? o.delivery_address : '') ||
            [o.upazila, o.district, o.division].filter(Boolean).join(', '),
          orderCount: 1,
          totalSpent: Number(o.total_amount || 0),
        });
      }
    }
    return Array.from(map.values());
  }, [orders]);

  const slug = (store.name || 'mastar-store')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'mastar-store';
  const dateStamp = new Date().toISOString().slice(0, 10);

  const handleExportJson = () => {
    downloadJson(`${slug}-backup-${dateStamp}.json`, {
      exported_at: new Date().toISOString(),
      store: {
        id: store.id,
        name: store.name,
        subdomain: store.subdomain,
        category: store.category,
        plan: store.plan,
      },
      products,
      orders,
      customers,
    });
  };

  const handleExportProductsCsv = () => {
    downloadCsv(
      `${slug}-products-${dateStamp}.csv`,
      ['ID', 'Title', 'Category', 'Price', 'Buying Price', 'Stock', 'Status', 'Image URL'],
      products.map((p) => [
        p.id,
        p.title,
        p.category || '',
        p.selling_price,
        p.buying_price ?? '',
        p.stock,
        p.status,
        getProductImages(p)[0] || '',
      ])
    );
  };

  const handleExportOrdersCsv = () => {
    downloadCsv(
      `${slug}-orders-${dateStamp}.csv`,
      ['Order ID', 'Date', 'Customer', 'Phone', 'Address', 'Status', 'Total', 'Payment'],
      orders.map((o) => [
        o.order_number || o.id,
        o.created_at,
        o.customer_name,
        o.customer_phone,
        o.address_detail ||
        (typeof o.delivery_address === 'string' ? o.delivery_address : '') ||
        [o.upazila, o.district, o.division].filter(Boolean).join(', '),
        o.status,
        o.total_amount,
        o.payment_method || '',
      ])
    );
  };

  const handleExportCustomersCsv = () => {
    downloadCsv(
      `${slug}-customers-${dateStamp}.csv`,
      ['Name', 'Phone', 'Address', 'Orders Count', 'Total Spent'],
      customers.map((c) => [c.name, c.phone, c.address, c.orderCount, c.totalSpent])
    );
  };

  const handleRequestDeletion = async () => {
    setDeleteError(null);
    if (confirmName.trim() !== store.name.trim()) {
      setDeleteError(
        isBn
          ? 'নিশ্চিত করতে অনুগ্রহ করে আপনার স্টোরের সঠিক নাম লিখুন।'
          : 'Please type your exact store name to confirm the deletion request.'
      );
      return;
    }

    setDeleteBusy(true);
    try {
      await sendPlatformSupportMessage({
        store_id: store.id,
        store_name: store.name,
        sender_name: store.owner_name || ownerEmail || store.name,
        message: `[ACCOUNT DELETION REQUEST] Merchant requested permanent deletion of store "${store.name}" (${store.subdomain}) and associated account (${ownerEmail || 'N/A'}).`,
      });
      setDeleteSent('logged');
      setConfirmName('');
      setDeleteOpen(false);
    } catch {
      const subject = encodeURIComponent(`[Account Deletion Request] ${store.name}`);
      const body = encodeURIComponent(
        `Please permanently delete my MASTAR store "${store.name}" (${store.subdomain}) and associated account (${ownerEmail || 'N/A'}).`
      );
      window.location.href = `mailto:support@mastarstore.com?subject=${subject}&body=${body}`;
      setDeleteSent('mailto');
      setDeleteOpen(false);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <>
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
            <Download className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              {isBn ? 'ডেটা এক্সপোর্ট ও ব্যাকআপ' : 'Data Export & Portability'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isBn
                ? 'যেকোনো সময় আপনার পণ্য, অর্ডার ও ক্রেতার তালিকা JSON বা CSV ফরম্যাটে ডাউনলোড করুন।'
                : 'Download your catalog, order ledger, and customer directory in JSON or CSV anytime.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{isBn ? 'পূর্ণ ব্যাকআপ (JSON)' : 'Full Backup (JSON)'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportProductsCsv}
            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isBn ? `পণ্য CSV (${products.length})` : `Products CSV (${products.length})`}</span>
          </button>
          <button
            type="button"
            onClick={handleExportOrdersCsv}
            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isBn ? `অর্ডার CSV (${orders.length})` : `Orders CSV (${orders.length})`}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCustomersCsv}
            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isBn ? `ক্রেতা CSV (${customers.length})` : `Customers CSV (${customers.length})`}</span>
          </button>
        </div>
      </section>

      {/* 6. Danger Zone: Delete Store / Request Account Deletion */}
      <section className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/70 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-rose-800 dark:text-rose-300">
                {isBn ? 'ডেঞ্জার জোন: স্টোর / অ্যাকাউন্ট মুছে ফেলা' : 'Danger Zone: Delete Store / Account'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'স্থায়ীভাবে আপনার স্টোর ও অ্যাকাউন্ট ডিলিট করার অনুরোধ পাঠান। অনুরোধের আগে অবশ্যই ডেটা ব্যাকআপ ডাউনলোড করুন।'
                  : 'Request permanent deletion of your store and merchant account. Export your backup before submitting.'}
              </p>
            </div>
          </div>

          {!deleteOpen && deleteSent === 'none' && (
            <button
              type="button"
              onClick={() => {
                setDeleteOpen(true);
                setDeleteError(null);
              }}
              className="h-9 px-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-semibold shrink-0 cursor-pointer"
            >
              {isBn ? 'ডিলিট রিকোয়েস্ট করুন' : 'Request Deletion'}
            </button>
          )}
        </div>

        {deleteSent !== 'none' && (
          <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
            {deleteSent === 'logged'
              ? isBn
                ? 'আপনার অ্যাকাউন্ট ডিলিট অনুরোধটি নথিভুক্ত হয়েছে। নিরাপত্তার স্বার্থে যাচাই শেষে আমাদের টিম আপনার স্টোর ও অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলবে।'
                : 'Your deletion request has been logged. For security, our team verifies ownership before permanently removing your store and account (or email support@mastarstore.com).'
              : isBn
                ? 'অনুরোধটি সরাসরি সংরক্ষণ করা যায়নি, তাই আপনার ইমেইল অ্যাপ খোলা হয়েছে। অনুগ্রহ করে ইমেইলটি support@mastarstore.com ঠিকানায় পাঠিয়ে দিন।'
                : 'We could not log the request automatically, so your email app was opened. Please send the prefilled email to support@mastarstore.com to complete your request.'}
          </div>
        )}

        {deleteOpen && (
          <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 space-y-3">
            <p className="text-xs text-rose-900 dark:text-rose-200">
              {isBn
                ? `নিশ্চিত করতে নিচের ঘরে আপনার স্টোরের নাম লিখুন: "${store.name}"`
                : `To confirm, type your exact store name below: "${store.name}"`}
            </p>
            {deleteError && (
              <p className="text-xs font-medium text-rose-700 dark:text-rose-300">{deleteError}</p>
            )}
            <input
              type="text"
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={store.name}
              className="w-full h-10 px-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteOpen(false);
                  setConfirmName('');
                  setDeleteError(null);
                }}
                className="h-9 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deleteBusy || confirmName.trim() !== store.name.trim()}
                onClick={handleRequestDeletion}
                className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {deleteBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>{isBn ? 'স্থায়ী ডিলিট অনুরোধ পাঠান' : 'Submit Deletion Request'}</span>
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
