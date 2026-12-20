export type Product = {
  product_id: string;
  cost: number;
  price: number;
  demand: number;
  space: number;
  pack_size?: number;
  visible_rate: number;
};

export type Shop = {
  storage_capacity: number;
  display_capacity: number;
  delivery_charge: number;
  visibility_ratio: number;
  planning_period: string;
};

export type PlanProduct = {
  id: string;
  pack_size?: number;
  order_packs?: number;
  visible_packs?: number;
  hidden_packs?: number;
  order: number;
  visible: number;
  hidden: number;
  sold: number;
  revenue: number;
  purchase_cost: number;
  unsold: number;
};

export type Capacity = {
  storage_used: number;
  storage_remaining: number;
  display_used: number;
  display_remaining: number;
};

export type MoneySummary = {
  revenue: number;
  purchases: number;
  delivery: number;
  profit: number;
};

export type Plan = {
  products: PlanProduct[];
  summary: MoneySummary;
  capacity: Capacity;
};

export type SolveResult = {
  status: string;
  pack_optimization?: { status: 'OPTIMAL' | 'FEASIBLE_LIMIT'; nodes: number; upper_bound_profit: number };
  iterations: number;
  lp_profit: number;
  rounded_profit: number;
  profit_gap: number;
  summary: MoneySummary;
  capacity: Capacity;
  products: PlanProduct[];
  rounded: Plan;
  shadow_prices: { storage: number; display: number };
  binding_constraints: number[];
};

export type Scenario = {
  id: string;
  label: string;
  change: string;
  result: SolveResult;
};

export type PlanMode = 'whole' | 'lp';

export type SolveStatus = 'idle' | 'loading' | 'ready' | 'error';

export type SimplexPivot = {
  iteration: number;
  entering: number;
  leaving: number;
  pivot: number;
  objective: number;
};

export type SimplexDemoData = {
  example: { products: Product[]; shop: Shop };
  columns: string[];
  constraints: string[];
  initial_basis: number[];
  trace: SimplexPivot[];
  tableaus: number[][][];
  objective: number;
  profit: number;
  solution: { sold: number; visible: number; hidden: number };
  status: string;
};
