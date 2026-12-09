export const ROLE_NAV_ITEMS = {
  trainee: [
    { label: 'Dashboard', href: '/trainee/dashboard', icon: 'home' },
    { label: 'Course Catalog', href: '/courses', icon: 'book' },
    { label: 'My Learning', href: '/trainee/learning', icon: 'graduation' },
    { label: 'Assessments', href: '/trainee/assessments', icon: 'clipboard' },
    { label: 'Trainer Library', href: '/library', icon: 'folder' },
    { label: 'Feedback', href: '/trainee/feedback', icon: 'message' },
    { label: 'Certificates', href: '/trainee/certificates', icon: 'award' },
    { label: 'My Profile', href: '/profile', icon: 'user' },
    { label: 'Account Settings', href: '/settings', icon: 'shield' },
    { label: 'Notifications', href: '/notifications', icon: 'bell' },
    { label: 'Help & Guide', href: '/help', icon: 'helpCircle' },
  ],
  trainer: [
    { label: 'Dashboard', href: '/trainer/dashboard', icon: 'home' },
    { label: 'Questionnaires', href: '/trainer/questionnaires', icon: 'clipboard' },
    { label: 'Trainer Library', href: '/trainer/library', icon: 'folder' },
    { label: 'My Competencies', href: '/trainer/competency', icon: 'award' },
    { label: 'Feedback', href: '/trainer/feedback', icon: 'message' },
    { label: 'My Profile', href: '/profile', icon: 'user' },
    { label: 'Account Settings', href: '/settings', icon: 'shield' },
    { label: 'Notifications', href: '/notifications', icon: 'bell' },
    { label: 'Help & Guide', href: '/help', icon: 'helpCircle' },
  ],
  admin: [
    { label: 'Analytics', href: '/admin/dashboard', icon: 'barChart' },
    { label: 'Pending Approvals', href: '/admin/users/pending', icon: 'users' },
    { label: 'User Approvals', href: '/admin/users', icon: 'users' },
    { label: 'Subjects & Courses', href: '/admin/courses', icon: 'book' },
    { label: 'Competency Matrix', href: '/admin/competency', icon: 'grid' },
    { label: 'Announcements', href: '/admin/announcements', icon: 'megaphone' },
    { label: 'Moderation', href: '/admin/moderation', icon: 'message' },
    { label: 'Audit Logs', href: '/admin/audit-logs', icon: 'shield' },
    { label: 'My Profile', href: '/profile', icon: 'user' },
    { label: 'Account Settings', href: '/settings', icon: 'shield' },
    { label: 'Notifications', href: '/notifications', icon: 'bell' },
    { label: 'Help & Guide', href: '/help', icon: 'helpCircle' },
  ],
};

export function getNavItemsForRole(role = 'trainee') {
  return ROLE_NAV_ITEMS[role] || ROLE_NAV_ITEMS.trainee;
}
