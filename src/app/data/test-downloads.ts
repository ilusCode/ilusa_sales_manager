export interface DownloadedFile {
  name: string;
  content: Blob;
}

/**
 * Keeps the files that are downloaded instead of downloading them, in tests. `stop` leaves the
 * browser as it was; with `broken`, no file can be created.
 */
export class TestDownloads {
  readonly files: DownloadedFile[] = [];
  broken = false;
  private readonly created: Blob[] = [];
  private readonly before = {
    create: URL.createObjectURL,
    revoke: URL.revokeObjectURL,
    click: HTMLAnchorElement.prototype.click,
  };

  constructor() {
    const { files, created } = this;
    URL.createObjectURL = (content) => {
      if (this.broken) throw new Error('The file cannot be created.');
      return `blob:${created.push(content as Blob) - 1}`;
    };
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = function () {
      files.push({ name: this.download, content: created[Number(this.href.slice(5))] });
    };
  }

  /** What the last file says. */
  text(): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(this.files.at(-1)!.content);
    });
  }

  stop(): void {
    URL.createObjectURL = this.before.create;
    URL.revokeObjectURL = this.before.revoke;
    HTMLAnchorElement.prototype.click = this.before.click;
  }
}
