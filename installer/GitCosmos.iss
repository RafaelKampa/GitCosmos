#ifndef PackageDir
  #error PackageDir is required
#endif
#ifndef AppVersion
  #define AppVersion "0.1.0"
#endif
#ifndef ReleaseDir
  #define ReleaseDir "."
#endif
#ifndef NumericVersion
  #define NumericVersion "0.1.0"
#endif
#ifnexist PackageDir + "\GitCosmos.exe"
  #error Build the self-contained package first
#endif
#include "GitDownload.iss"

[Setup]
AppId={{AEE85CB0-1280-4D5C-A154-D1A89621C469}
AppName=GitCosmos
AppVersion={#AppVersion}
VersionInfoVersion={#NumericVersion}
AppPublisher=Rafael Kampa
AppPublisherURL=https://github.com/RafaelKampa/GitCosmos
DefaultDirName={localappdata}\Programs\GitCosmos
DefaultGroupName=GitCosmos
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.19045
AppMutex=Local\GitCosmos.Desktop
CloseApplications=no
RestartApplications=no
UninstallDisplayIcon={app}\GitCosmos.ico
SetupIconFile={#PackageDir}\GitCosmos.ico
LicenseFile={#PackageDir}\LICENSE
OutputDir={#ReleaseDir}
OutputBaseFilename=GitCosmos-{#AppVersion}-win-x64-setup
Compression=lzma2/fast
CompressionThreads=1
SolidCompression=yes
WizardStyle=modern
WizardImageFile=WizardImage.bmp
WizardSmallImageFile=WizardSmallImage.bmp
WizardImageBackColor=clBlack
WizardImageStretch=yes
SetupLogging=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"

[CustomMessages]
english.StopGitCosmos=Stop GitCosmos
brazilianportuguese.StopGitCosmos=Encerrar GitCosmos
spanish.StopGitCosmos=Cerrar GitCosmos
english.DesktopShortcut=Create a desktop shortcut
brazilianportuguese.DesktopShortcut=Criar atalho na área de trabalho
spanish.DesktopShortcut=Crear acceso directo en el escritorio
english.LaunchGitCosmos=Run GitCosmos
brazilianportuguese.LaunchGitCosmos=Executar GitCosmos
spanish.LaunchGitCosmos=Ejecutar GitCosmos
english.GitTitle=Git installation
brazilianportuguese.GitTitle=Instalação do Git
spanish.GitTitle=Instalación de Git
english.GitSubtitle=GitCosmos requires Git 2.38 or newer for repository operations.
brazilianportuguese.GitSubtitle=O GitCosmos precisa do Git 2.38 ou superior para operar repositórios.
spanish.GitSubtitle=GitCosmos necesita Git 2.38 o posterior para operar repositorios.
english.GitExplanation=A compatible Git installation was not found in PATH or common installation folders.%n%nYou can download Git for Windows from the official project. Internet is required. Its installer will open so you can review the options; it may ask for permissions.%n%nThis step is optional. Without Git, finish installing GitCosmos and install or select a compatible Git later in Settings. Git is installed separately and will remain if GitCosmos is uninstalled.
brazilianportuguese.GitExplanation=Não foi encontrada uma instalação compatível do Git no PATH ou nas pastas comuns.%n%nVocê pode baixar o Git for Windows do projeto oficial. É necessário acesso à internet. O instalador do Git será aberto para você revisar as opções; ele pode solicitar permissões.%n%nEsta etapa é opcional. Sem o Git, conclua a instalação do GitCosmos e instale ou selecione um Git compatível depois nas Configurações. O Git é instalado separadamente e permanece ao desinstalar o GitCosmos.
spanish.GitExplanation=No se encontró una instalación compatible de Git en PATH o en las carpetas habituales.%n%nPuede descargar Git for Windows del proyecto oficial. Se requiere internet. Su instalador se abrirá para revisar las opciones; puede solicitar permisos.%n%nEste paso es opcional. Sin Git, termine de instalar GitCosmos e instale o seleccione un Git compatible después en Configuración. Git se instala por separado y permanece al desinstalar GitCosmos.
english.GitOffer=Download and install Git for Windows {#GitVersion}
brazilianportuguese.GitOffer=Baixar e instalar o Git for Windows {#GitVersion}
spanish.GitOffer=Descargar e instalar Git for Windows {#GitVersion}
english.GitDownloading=Downloading Git for Windows
brazilianportuguese.GitDownloading=Baixando o Git for Windows
spanish.GitDownloading=Descargando Git for Windows
english.GitDownloadDetail=Downloading from the official project and checking SHA-256. You can cancel.
brazilianportuguese.GitDownloadDetail=Baixando do projeto oficial e verificando o SHA-256. Você pode cancelar.
spanish.GitDownloadDetail=Descargando del proyecto oficial y verificando SHA-256. Puede cancelar.
english.GitChecking=Checking Git installations
brazilianportuguese.GitChecking=Verificando instalações do Git
spanish.GitChecking=Verificando instalaciones de Git
english.GitFailed=Git could not be downloaded or installed, or a compatible version could not be confirmed.%n%nYou can try again, or uncheck the Git option and continue installing GitCosmos. No repositories or Git credentials were changed by GitCosmos Setup.
brazilianportuguese.GitFailed=Não foi possível baixar ou instalar o Git, ou confirmar uma versão compatível.%n%nVocê pode tentar novamente ou desmarcar a opção do Git e continuar instalando o GitCosmos. O instalador do GitCosmos não alterou repositórios ou credenciais Git.
spanish.GitFailed=No se pudo descargar o instalar Git, o confirmar una versión compatible.%n%nPuede intentarlo de nuevo o desmarcar la opción de Git y continuar instalando GitCosmos. El instalador de GitCosmos no modificó repositorios ni credenciales Git.

[Tasks]
Name: "desktopicon"; Description: "{cm:DesktopShortcut}"; Flags: unchecked

[Files]
Source: "{#PackageDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "Detect-Git.ps1"; Flags: dontcopy

[InstallDelete]
Type: filesandordirs; Name: "{app}\wwwroot\assets"

[Icons]
Name: "{group}\GitCosmos"; Filename: "{app}\GitCosmos.exe"; Parameters: "--desktop"; WorkingDir: "{app}"; IconFilename: "{app}\GitCosmos.ico"
Name: "{group}\{cm:StopGitCosmos}"; Filename: "{app}\GitCosmos.exe"; Parameters: "--stop"; WorkingDir: "{app}"; IconFilename: "{app}\GitCosmos.ico"
Name: "{autodesktop}\GitCosmos"; Filename: "{app}\GitCosmos.exe"; Parameters: "--desktop"; WorkingDir: "{app}"; Tasks: desktopicon; IconFilename: "{app}\GitCosmos.ico"

[Run]
Filename: "{app}\GitCosmos.exe"; Parameters: "--desktop"; WorkingDir: "{app}"; Description: "{cm:LaunchGitCosmos}"; Flags: nowait postinstall skipifsilent runasoriginaluser

[Code]
var
  GitPage: TInputOptionWizardPage;
  GitDownloadPage: TDownloadWizardPage;
  GitCheckPage: TOutputMarqueeProgressWizardPage;
  GitCompatible: Boolean;

function HasCompatibleGit: Boolean;
var
  ExitCode: Integer;
  Status: AnsiString;
  ResultPath: String;
begin
  Result := False;
  ResultPath := ExpandConstant('{tmp}\git-detection.txt');
  DeleteFile(ResultPath);
  GitCheckPage.Show;
  GitCheckPage.Animate;
  try
    try
      ExtractTemporaryFile('Detect-Git.ps1');
      if Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
        '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' +
        ExpandConstant('{tmp}\Detect-Git.ps1') + '" -ResultFile "' + ResultPath + '"',
        '', SW_HIDE, ewWaitUntilTerminated, ExitCode) and (ExitCode = 0) then
        if LoadStringFromFile(ResultPath, Status) then
          Result := Trim(String(Status)) = 'compatible';
    except
      Log('Git compatibility detection was unavailable.');
    end;
  finally
    GitCheckPage.Hide;
  end;
end;

procedure InitializeWizard;
begin
  GitCompatible := False;
  GitCheckPage := CreateOutputMarqueeProgressPage(CustomMessage('GitChecking'), CustomMessage('GitSubtitle'));
  GitPage := CreateInputOptionPage(wpSelectTasks, CustomMessage('GitTitle'),
    CustomMessage('GitSubtitle'), CustomMessage('GitExplanation'), False, False);
  GitPage.Add(CustomMessage('GitOffer'));
  GitPage.Values[0] := False;
  GitDownloadPage := CreateDownloadPage(CustomMessage('GitDownloading'),
    CustomMessage('GitDownloadDetail'), nil);
  if not WizardSilent then GitCompatible := HasCompatibleGit;
end;

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := (PageID = GitPage.ID) and (GitCompatible or WizardSilent);
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  ExitCode: Integer;
begin
  Result := True;
  if (CurPageID <> GitPage.ID) or WizardSilent then Exit;
  if not GitPage.Values[0] then Exit;
  GitCompatible := HasCompatibleGit;
  if GitCompatible then Exit;
  try
    GitDownloadPage.Clear;
    GitDownloadPage.Add('{#GitDownloadURL}', 'git-for-windows.exe', '{#GitDownloadSHA256}');
    GitDownloadPage.Show;
    try
      GitDownloadPage.Download;
    finally
      GitDownloadPage.Hide;
    end;
    { Keep Git's own wizard visible so the user reviews its independent setup. }
    if not Exec(ExpandConstant('{tmp}\git-for-windows.exe'),
      '/CURRENTUSER /NORESTART /SP- /DIR="' + ExpandConstant('{localappdata}\Programs\Git') + '"',
      ExpandConstant('{tmp}'), SW_SHOW, ewWaitUntilTerminated, ExitCode) then
      RaiseException('Git installer could not be started.');
    if (ExitCode <> 0) and (ExitCode <> 3010) then
      RaiseException('Git installer did not complete.');
    GitCompatible := HasCompatibleGit;
    if not GitCompatible then RaiseException('Git compatibility could not be confirmed.');
  except
    Log('Optional Git prerequisite was not completed.');
    if not GitDownloadPage.AbortedByUser then
      MsgBox(CustomMessage('GitFailed'), mbError, MB_OK);
    Result := False;
  end;
end;
