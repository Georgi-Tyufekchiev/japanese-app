import { createMemoryStore } from '../lyrics/memoryStore';
import { FILE_MEMORY_MAX, readFileMemory } from './fileMemory';

const store = createMemoryStore('onigi-reader:file-memory', readFileMemory, FILE_MEMORY_MAX);

export const getFileMemory = store.get;
export const setFileMemory = store.set;
