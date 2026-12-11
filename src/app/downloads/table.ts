export interface TableColumn {
  title: string;
  /** Width in Excel, in characters. */
  width: number;
  format?: 'currency' | 'integer';
}

export interface Table {
  name: string;
  columns: TableColumn[];
  rows: (string | number)[][];
}
