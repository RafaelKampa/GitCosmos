using FluentValidation;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Statistics;
namespace GitCosmos.Application.Validators.Statistics;
public class StatisticsRequestValidator:AbstractValidator<StatisticsRequest>
{
 public StatisticsRequestValidator()
 {
  RuleFor(x=>x).Must(x=>x.RepositoryId>=0&&x.WorkspaceId>=0&&(x.RepositoryId>0||x.WorkspaceId>0)&&x.From.Year>=1970&&x.To.Year<=9998&&x.To>=x.From&&x.To.DayNumber-x.From.DayNumber<=3660).WithMessage(_=>LocalizedText.Get("statistics.invalid"));
  RuleFor(x=>x.Reference).Must(ValidReference).WithMessage(_=>LocalizedText.Get("statistics.invalid"));
  RuleFor(x=>x.Author).Must(value=>value is not null&&value.Length<=254&&!value.Any(char.IsControl)).WithMessage(_=>LocalizedText.Get("statistics.invalid"));
 }
 public static bool ValidReference(string? value)=>!string.IsNullOrWhiteSpace(value)&&value.Length<=255&&!value.StartsWith('-')&&!value.Any(char.IsControl);
}
public class StatisticsTreeRequestValidator:AbstractValidator<StatisticsTreeRequest>
{
 public StatisticsTreeRequestValidator()
 {
  RuleFor(x=>x.RepositoryId).GreaterThan(0).WithMessage(_=>LocalizedText.Get("repository.invalid_id"));
  RuleFor(x=>x.WorkspaceId).GreaterThanOrEqualTo(0).WithMessage(_=>LocalizedText.Get("workspace.invalid_id"));
  RuleFor(x=>x.Reference).Must(StatisticsRequestValidator.ValidReference).WithMessage(_=>LocalizedText.Get("statistics.invalid"));
  RuleFor(x=>x.Path).Must(ValidPath).WithMessage(_=>LocalizedText.Get("statistics.invalid"));
 }
 public static bool ValidPath(string? value)=>value is not null&&value.Length<=4096&&!value.Any(char.IsControl)&&!value.Contains('\\')&&!value.StartsWith('/')&&!value.Contains(':')&&value.Split('/').All(part=>part is not (".." or "."));
}
