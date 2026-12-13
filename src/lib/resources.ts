// Every table the admin area manages, and what an admin may do with it.
// The generic pages under src/app/[resource] read this config, so adding a
// table here adds its list, detail, create and edit pages.

export type ColumnFormat = "text" | "long" | "date" | "boolean" | "number" | "image" | "id" | "votes";

export type Column = {
  key: string;
  label: string;
  format?: ColumnFormat;
  // Show a related row's label instead of the raw foreign key.
  relation?: Relation;
  // Comes from the sign-in account (auth.users), not the table: see
  // Resource.accounts.
  account?: boolean;
  // Worked out by the app, not stored in the table (e.g. vote totals).
  computed?: boolean;
};

export type Relation = { table: string; labelColumn: string };

export type Field = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "boolean" | "select";
  required?: boolean;
  // For "select": options come from another table.
  relation?: Relation;
  help?: string;
};

export type Child = {
  title: string;
  resource: string; // slug of the child resource
  foreignKey: string;
};

export type Resource = {
  slug: string;
  table: string;
  title: string;
  singular: string;
  group: "People" | "Activity" | "Prompt chains";
  description: string;
  idType: "number" | "uuid";
  labelColumn: string;
  orderBy: { column: string; ascending: boolean };
  // Text columns searched with the list page's search box.
  search?: string[];
  listColumns: Column[];
  // Columns shown on the detail page (defaults to listColumns + created/modified).
  detailColumns?: Column[];
  can: { create?: boolean; update?: boolean; delete?: boolean };
  fields?: Field[];
  // Only these fields can be edited on an existing row (defaults to all fields).
  updateFields?: string[];
  children?: Child[];
  // Huge tables: use a fast estimated count on the list page.
  estimateCount?: boolean;
  // Rows are profiles: add each one's email and sign-in dates from
  // auth.users (through the superadmin-only admin_list_users() function).
  accounts?: boolean;
  // Each row gets a "votes" value ({ up, down }): from its own votes
  // ("suggestion") or from the votes on all of its suggestions ("generation").
  votes?: "suggestion" | "generation";
  // The list and record views group rows by place (same title) instead of
  // showing every copy: see src/lib/places.ts.
  groupByPlace?: boolean;
};

const created: Column = { key: "created_at", label: "Created", format: "date" };
const modified: Column = { key: "updated_at", label: "Updated", format: "date" };

const PROFILE: Relation = { table: "profiles", labelColumn: "first_name" };
const GENERATION: Relation = { table: "generations", labelColumn: "starting_point" };
const SUGGESTION: Relation = { table: "suggestions", labelColumn: "title" };
const CHAIN: Relation = { table: "prompt_chains", labelColumn: "name" };
const RUN: Relation = { table: "prompt_chain_runs", labelColumn: "id" };

export const RESOURCES: Resource[] = [
  // --- People ---
  {
    slug: "users",
    table: "profiles",
    title: "Users",
    singular: "User",
    group: "People",
    description: "Every Free NYC account: email, name and sign-in dates. Read-only.",
    idType: "uuid",
    labelColumn: "email",
    orderBy: { column: "updated_at", ascending: false },
    search: ["first_name", "last_name"],
    accounts: true,
    listColumns: [
      { key: "avatar_url", label: "Photo", format: "image" },
      { key: "email", label: "Email", account: true },
      { key: "first_name", label: "First name" },
      { key: "last_name", label: "Last name" },
      { key: "is_superadmin", label: "Superadmin", format: "boolean" },
      { key: "signed_up_at", label: "Signed up", format: "date", account: true },
      { key: "last_sign_in_at", label: "Last sign-in", format: "date", account: true },
    ],
    detailColumns: [
      { key: "id", label: "ID", format: "id" },
      { key: "avatar_url", label: "Photo", format: "image" },
      { key: "email", label: "Email", account: true },
      { key: "first_name", label: "First name" },
      { key: "last_name", label: "Last name" },
      { key: "is_superadmin", label: "Superadmin", format: "boolean" },
      { key: "signed_up_at", label: "Signed up", format: "date", account: true },
      { key: "last_sign_in_at", label: "Last sign-in", format: "date", account: true },
      modified,
    ],
    can: {},
    children: [
      { title: "Searches", resource: "searches", foreignKey: "user_id" },
      { title: "Votes", resource: "votes", foreignKey: "user_id" },
    ],
  },

  // --- Activity ---
  {
    slug: "searches",
    table: "generations",
    title: "Searches",
    singular: "Search",
    group: "Activity",
    description: "Each time someone asked Free NYC for ideas: where they started and what they wanted. Read-only.",
    idType: "number",
    labelColumn: "starting_point",
    orderBy: { column: "created_at", ascending: false },
    search: ["starting_point", "activity_type", "time_of_day"],
    listColumns: [
      { key: "starting_point", label: "Starting point", format: "long" },
      { key: "activity_type", label: "Activity type" },
      { key: "time_of_day", label: "Time of day" },
      { key: "max_travel_minutes", label: "Max travel (min)", format: "number" },
      { key: "votes", label: "Votes", format: "votes", computed: true },
      { key: "user_id", label: "User", relation: PROFILE },
      created,
    ],
    votes: "generation",
    detailColumns: [
      { key: "starting_point", label: "Starting point", format: "long" },
      { key: "start_lat", label: "Latitude", format: "number" },
      { key: "start_lon", label: "Longitude", format: "number" },
      { key: "activity_type", label: "Activity type" },
      { key: "time_of_day", label: "Time of day" },
      { key: "max_travel_minutes", label: "Max travel (min)", format: "number" },
      { key: "user_id", label: "User", relation: PROFILE },
      { key: "votes", label: "Votes on its suggestions", format: "votes", computed: true },
      { key: "prompt", label: "Prompt sent to Gemini", format: "long" },
      created,
    ],
    can: {},
    children: [{ title: "Suggestions", resource: "suggestions", foreignKey: "generation_id" }],
  },
  {
    slug: "suggestions",
    table: "suggestions",
    title: "Suggestions",
    singular: "Suggestion",
    group: "Activity",
    description: "Places Gemini suggests, grouped: each place appears once, however many searches it came up in. Fix or remove bad ones here.",
    idType: "number",
    labelColumn: "title",
    orderBy: { column: "created_at", ascending: false },
    search: ["title", "description", "neighborhood"],
    groupByPlace: true,
    votes: "suggestion",
    // Used where single copies are listed (e.g. a search's suggestions).
    listColumns: [
      { key: "title", label: "Title" },
      { key: "neighborhood", label: "Neighborhood" },
      { key: "votes", label: "Votes", format: "votes", computed: true },
      { key: "generation_id", label: "Search", relation: GENERATION },
      created,
    ],
    detailColumns: [
      { key: "title", label: "Title" },
      { key: "neighborhood", label: "Neighborhood" },
      { key: "activity_type", label: "Activity type" },
      { key: "description", label: "Description", format: "long" },
      { key: "transit_directions", label: "Transit directions", format: "long" },
      { key: "generation_id", label: "Search", relation: GENERATION },
      { key: "user_id", label: "User", relation: PROFILE },
      created,
    ],
    can: { update: true, delete: true },
    fields: [
      { key: "title", label: "Title", type: "text", required: true },
      { key: "neighborhood", label: "Neighborhood", type: "text" },
      { key: "description", label: "Description", type: "textarea", required: true },
      { key: "transit_directions", label: "Transit directions", type: "textarea" },
    ],
    children: [{ title: "Votes", resource: "votes", foreignKey: "suggestion_id" }],
  },
  {
    slug: "votes",
    table: "votes",
    title: "Votes",
    singular: "Vote",
    group: "Activity",
    description: "Upvotes (+1) and downvotes (-1) on suggestions. Read-only.",
    idType: "number",
    labelColumn: "id",
    orderBy: { column: "created_at", ascending: false },
    listColumns: [
      { key: "suggestion_id", label: "Suggestion", relation: SUGGESTION },
      { key: "value", label: "Vote", format: "number" },
      { key: "user_id", label: "User", relation: PROFILE },
      created,
    ],
    // No updated_at column, so list the detail columns explicitly.
    detailColumns: [
      { key: "suggestion_id", label: "Suggestion", relation: SUGGESTION },
      { key: "value", label: "Vote", format: "number" },
      { key: "user_id", label: "User", relation: PROFILE },
      created,
    ],
    can: {},
  },

  // --- Prompt chains ---
  {
    slug: "prompt-chains",
    table: "prompt_chains",
    title: "Prompt chains",
    singular: "Prompt chain",
    group: "Prompt chains",
    description: "Multi-step prompt recipes built in the prompt chain tool. Read-only here.",
    idType: "number",
    labelColumn: "name",
    orderBy: { column: "created_at", ascending: false },
    search: ["name", "description"],
    listColumns: [
      { key: "name", label: "Name" },
      { key: "description", label: "Description", format: "long" },
      { key: "created_by", label: "Created by", relation: PROFILE },
      created,
    ],
    detailColumns: [
      { key: "name", label: "Name" },
      { key: "description", label: "Description", format: "long" },
      { key: "created_by", label: "Created by", relation: PROFILE },
      created,
      modified,
    ],
    can: {},
    children: [
      { title: "Steps", resource: "prompt-chain-steps", foreignKey: "chain_id" },
      { title: "Runs", resource: "prompt-chain-runs", foreignKey: "chain_id" },
    ],
  },
  {
    slug: "prompt-chain-steps",
    table: "prompt_chain_steps",
    title: "Prompt chain steps",
    singular: "Prompt chain step",
    group: "Prompt chains",
    description: "Each step of each chain: model, prompts and temperature. Read-only.",
    idType: "number",
    labelColumn: "title",
    orderBy: { column: "chain_id", ascending: false },
    search: ["title", "system_prompt", "user_prompt"],
    listColumns: [
      { key: "chain_id", label: "Prompt chain", relation: CHAIN },
      { key: "step_order", label: "Step #", format: "number" },
      { key: "title", label: "Title" },
      { key: "model", label: "Model" },
      { key: "temperature", label: "Temperature", format: "number" },
      { key: "output_type", label: "Output" },
    ],
    detailColumns: [
      { key: "chain_id", label: "Prompt chain", relation: CHAIN },
      { key: "step_order", label: "Step #", format: "number" },
      { key: "title", label: "Title" },
      { key: "model", label: "Model" },
      { key: "temperature", label: "Temperature", format: "number" },
      { key: "output_type", label: "Output" },
      { key: "system_prompt", label: "System prompt", format: "long" },
      { key: "user_prompt", label: "User prompt", format: "long" },
      created,
      modified,
    ],
    can: {},
  },
  {
    slug: "prompt-chain-runs",
    table: "prompt_chain_runs",
    title: "Prompt chain runs",
    singular: "Prompt chain run",
    group: "Prompt chains",
    description: "Every test run of a chain, with its inputs and output. Read-only.",
    idType: "number",
    labelColumn: "id",
    orderBy: { column: "created_at", ascending: false },
    listColumns: [
      { key: "id", label: "Run", format: "number" },
      { key: "chain_id", label: "Prompt chain", relation: CHAIN },
      { key: "status", label: "Status" },
      { key: "user_id", label: "Run by", relation: PROFILE },
      created,
    ],
    detailColumns: [
      { key: "chain_id", label: "Prompt chain", relation: CHAIN },
      { key: "status", label: "Status" },
      { key: "user_id", label: "Run by", relation: PROFILE },
      { key: "inputs", label: "Inputs", format: "long" },
      { key: "final_output", label: "Final output", format: "long" },
      { key: "suggestions", label: "Suggestions", format: "long" },
      { key: "error", label: "Error", format: "long" },
      created,
      { key: "finished_at", label: "Finished", format: "date" },
    ],
    can: {},
    children: [{ title: "Step outputs", resource: "prompt-chain-run-steps", foreignKey: "run_id" }],
  },
  {
    slug: "prompt-chain-run-steps",
    table: "prompt_chain_run_steps",
    title: "Run step outputs",
    singular: "Run step output",
    group: "Prompt chains",
    description: "What each step of each run sent to the model and got back. Read-only.",
    idType: "number",
    labelColumn: "title",
    orderBy: { column: "created_at", ascending: false },
    search: ["title", "output"],
    listColumns: [
      { key: "run_id", label: "Run", relation: RUN },
      { key: "step_order", label: "Step #", format: "number" },
      { key: "title", label: "Title" },
      { key: "model", label: "Model" },
      { key: "duration_ms", label: "ms", format: "number" },
      { key: "output", label: "Output", format: "long" },
    ],
    detailColumns: [
      { key: "run_id", label: "Run", relation: RUN },
      { key: "step_order", label: "Step #", format: "number" },
      { key: "title", label: "Title" },
      { key: "model", label: "Model" },
      { key: "temperature", label: "Temperature", format: "number" },
      { key: "duration_ms", label: "Duration (ms)", format: "number" },
      { key: "system_prompt", label: "System prompt", format: "long" },
      { key: "user_prompt", label: "User prompt", format: "long" },
      { key: "output", label: "Output", format: "long" },
      created,
    ],
    can: {},
  },
];

export const RESOURCE_GROUPS = ["People", "Activity", "Prompt chains"] as const;

export function getResource(slug: string) {
  return RESOURCES.find((r) => r.slug === slug) ?? null;
}

export function detailColumnsOf(resource: Resource) {
  return resource.detailColumns ?? [...resource.listColumns.filter((c) => c.key !== created.key && c.key !== modified.key), created, modified];
}

// Columns that store the "label" for a row, so links can show something readable.
export function permissionSummary(resource: Resource) {
  const ops = ["Read"];
  if (resource.can.create) ops.push("Create");
  if (resource.can.update) ops.push("Update");
  if (resource.can.delete) ops.push("Delete");
  return ops.join(" · ");
}
