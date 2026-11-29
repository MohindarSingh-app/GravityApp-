import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OperationsService } from '../../../../core/services/operations.service';

@Component({
  selector: 'app-finance-page',
  imports: [RouterLink],
  templateUrl: './finance-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FinancePage {
  readonly ops = inject(OperationsService);
}
