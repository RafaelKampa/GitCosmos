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

[Tasks]
Name: "desktopicon"; Description: "{cm:DesktopShortcut}"; Flags: unchecked

[Files]
Source: "{#PackageDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
Type: filesandordirs; Name: "{app}\wwwroot\assets"

[Icons]
Name: "{group}\GitCosmos"; Filename: "{app}\GitCosmos.exe"; Parameters: "--desktop"; WorkingDir: "{app}"; IconFilename: "{app}\GitCosmos.ico"
Name: "{group}\{cm:StopGitCosmos}"; Filename: "{app}\GitCosmos.exe"; Parameters: "--stop"; WorkingDir: "{app}"; IconFilename: "{app}\GitCosmos.ico"
Name: "{autodesktop}\GitCosmos"; Filename: "{app}\GitCosmos.exe"; Parameters: "--desktop"; WorkingDir: "{app}"; Tasks: desktopicon; IconFilename: "{app}\GitCosmos.ico"

[Run]
Filename: "{app}\GitCosmos.exe"; Parameters: "--desktop"; WorkingDir: "{app}"; Description: "{cm:LaunchGitCosmos}"; Flags: nowait postinstall skipifsilent runasoriginaluser
