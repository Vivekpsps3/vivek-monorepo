import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SignalHouseComponent } from '../signal-house/signal-house.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, SignalHouseComponent],
  templateUrl: './home.component.html',
})
export class HomeComponent {}
