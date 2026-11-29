export interface RepositoryConsoleTool { id: 'powershell' | 'gitbash' | 'vscode'; name: string; }
export interface RepositoryConsoleRequest { repositoryId: number; workspaceId: number; tool: string; submodulePath?: string; }
