"use client";

import { createContext, useContext } from "react";

export type ApiProfile = {
  display_name: string;
  preferences: Record<string, string | number | boolean | null>;
  avatar_url: string | null;
};

export const AccountProfileContext = createContext<{
  profile: ApiProfile | null;
  photo: string | null;
  setProfile: (profile: ApiProfile) => void;
  setTeacherPhoto: (photo: string | null) => void;
}>({
  profile: null,
  photo: null,
  setProfile: () => {},
  setTeacherPhoto: () => {},
});

export function useAccountProfile() {
  return useContext(AccountProfileContext);
}
