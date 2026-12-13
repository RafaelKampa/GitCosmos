export interface RepositoryConsoleTool { id: 'powershell' | 'gitbash' | 'vscode' | 'configured'; name: string; }
export interface RepositoryConsoleRequest { repositoryId: number; workspaceId: number; tool: string; submodulePath?: string; }
