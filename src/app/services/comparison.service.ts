import { Injectable } from '@angular/core';
import {
  ComparableEntity,
  comparisonEntityKey,
} from '../components/card/club-comparison.utils';

@Injectable({ providedIn: 'root' })
export class ComparisonService {
  private _items: ComparableEntity[] = [];

  get items(): ComparableEntity[] {
    return this._items;
  }

  isSelected(item: Pick<ComparableEntity, 'kind' | 'club_name'> | null | undefined): boolean {
    if (!item) return false;
    const key = comparisonEntityKey(item);
    return this._items.some(entry => comparisonEntityKey(entry) === key);
  }

  toggle(item: ComparableEntity | null | undefined): void {
    if (!item) return;
    if (this.isSelected(item)) {
      this.remove(item);
      return;
    }
    if (this._items.length >= 2) return;
    this._items = [...this._items, item];
  }

  addOrReplaceSecond(item: ComparableEntity): void {
    if (this.isSelected(item)) return;
    if (this._items.length < 2) {
      this._items = [...this._items, item];
      return;
    }
    this._items = [this._items[0], item];
  }

  replaceAt(index: 0 | 1, item: ComparableEntity): void {
    if (this.isSelected(item)) {
      const existingIdx = this._items.findIndex(
        entry => comparisonEntityKey(entry) === comparisonEntityKey(item)
      );
      if (existingIdx !== -1 && existingIdx !== index && this._items.length === 2) {
        this.swap();
      }
      return;
    }
    if (index >= this._items.length) {
      this._items = [...this._items, item].slice(0, 2);
      return;
    }
    const next = [...this._items];
    next[index] = item;
    this._items = next;
  }

  remove(item: Pick<ComparableEntity, 'kind' | 'club_name'> | null | undefined): void {
    if (!item) return;
    const key = comparisonEntityKey(item);
    this._items = this._items.filter(entry => comparisonEntityKey(entry) !== key);
  }

  swap(): void {
    if (this._items.length !== 2) return;
    this._items = [this._items[1], this._items[0]];
  }

  clear(): void {
    this._items = [];
  }
}
