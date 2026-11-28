export interface ExplorerNode {
  id: string;
  title: string;
  href?: string;
  children?: ExplorerNode[];
  keywords?: string;
  count?: number;
  badge?: string;
}
