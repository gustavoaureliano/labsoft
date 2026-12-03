import type { TeacherProfile } from "@/lib/api/types";

export const demoTeacherId = process.env.NEXT_PUBLIC_DEMO_TEACHER_ID
  || "11111111-1111-1111-1111-111111111111";

export const demoTeacherProfileKey = "aprovaai-teacher-profile-demo";

export const demoTeacherProfile: TeacherProfile = {
  display_name: "Prof. Fulano",
  bio: "",
  education: "",
  experience: "",
  expertise: "",
  photo_url: null,
};
