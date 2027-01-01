export interface OptionalCheckDefinition {
  key: string;
  label: string;
  description: string;
  essential?: boolean;
}

export const OPTIONAL_CHECKS_CATALOG: OptionalCheckDefinition[] = [
  { key: "budget", label: "Budget", description: "Allocated budget range or commercial bounds" },
  {
    key: "timeline",
    label: "Timeline",
    description: "Target launch date or milestones (essential)",
    essential: true,
  },
  {
    key: "revision_rounds",
    label: "Revision limits",
    description: "Included design or feedback revision rounds",
  },
  {
    key: "content_ownership",
    label: "Content ownership",
    description: "Who supplies written copy, images, and brand assets",
  },
  {
    key: "hosting_responsibility",
    label: "Hosting and domain",
    description: "Domain registration, DNS, SSL, and hosting ownership",
  },
  {
    key: "maintenance_support",
    label: "Maintenance and support",
    description: "Post-launch maintenance, bug-fix window, or SLA",
  },
  {
    key: "user_roles_auth",
    label: "User authentication",
    description: "User roles, login methods, and permissions",
  },
  {
    key: "accessibility",
    label: "Accessibility",
    description: "WCAG / keyboard navigation / screen reader requirements",
  },
  {
    key: "integrations_apis",
    label: "Technical integrations",
    description: "Third-party APIs, webhooks, CRM, or payment systems",
  },
  {
    key: "acceptance_criteria",
    label: "Acceptance criteria",
    description: "Definition of done and client sign-off process",
  },
  {
    key: "deployment_responsibility",
    label: "Deployment responsibility",
    description: "Production deployment, CI/CD, and handover ownership",
  },
];
