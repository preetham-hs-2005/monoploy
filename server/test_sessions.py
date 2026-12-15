import time
import asyncio
import unittest
from copy import deepcopy
from unittest.mock import patch
from fastapi.testclient import TestClient
from . import main as game

class SessionFeatures(unittest.TestCase):
    def setUp(self):
        self.save = patch.object(game, 'save_rooms').start()
        self.stats = patch.object(game.accounts, 'increment').start()
        patch.object(game.accounts, 'verify', side_effect=lambda token: token).start()
        self.client = TestClient(game.app)
        self.host = {'playerId': 'host', 'seatKey': 'h'*32, 'name': 'Host'}
        self.guest = {'playerId': 'guest', 'seatKey': 'g'*32, 'name': 'Guest'}
        self.code = self.client.post('/api/rooms', json=self.host, headers={'Authorization': 'Bearer account-a'}).json()['room']['code']
        self.client.post(f'/api/rooms/{self.code}/join', json=self.guest)
        self.room = game.rooms[self.code]
    def tearDown(self):
        patch.stopall()
        game.rooms.pop(self.code, None)
    def test_account_recovers_same_seat_across_devices(self):
        response = self.client.post(f'/api/rooms/{self.code}/join', json={**self.host, 'playerId':'new-device','seatKey':'x'*32}, headers={'Authorization':'Bearer account-a'})
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.json()['selfId'],'host')
        self.assertEqual(len(response.json()['room']['players']),2)
        denied=self.client.post(f'/api/rooms/{self.code}/join',json=self.host)
        self.assertEqual(denied.status_code,403)
        self.assertNotIn('_seatAccounts',response.json()['room'])
    def test_lobby_names_colors_and_host_settings(self):
        game.execute(self.room,'host',{'action':'rename','name':'Race Fan'})
        self.assertEqual(self.room['players'][0]['name'],'Race Fan')
        game.execute(self.room,'host',{'action':'choose_color','color':game.PAWN_COLORS[4]})
        with self.assertRaises(ValueError):game.execute(self.room,'guest',{'action':'choose_color','color':game.PAWN_COLORS[4]})
        with self.assertRaises(ValueError):game.execute(self.room,'guest',{'action':'settings','startingCash':2500,'turnSeconds':30})
        game.execute(self.room,'host',{'action':'settings','startingCash':2500,'turnSeconds':30})
        game.execute(self.room,'host',{'action':'start'})
        self.assertEqual([p['cash'] for p in self.room['players']],[2500,2500])
        self.assertAlmostEqual(self.room['turnDeadline']-time.time(),30,delta=2)
        with self.assertRaises(ValueError):game.execute(self.room,'host',{'action':'rename','name':'Midgame'})

    def test_only_host_can_remove_another_player_from_the_lobby(self):
        rejoin = f'/api/rooms/{self.code}/join'
        self.client.post(rejoin, json=self.guest, headers={'Authorization': 'Bearer account-b'}).raise_for_status()
        remove_guest = {'action': 'remove_lobby_player', 'targetId': 'guest'}
        with self.assertRaisesRegex(ValueError, 'Only the host'):
            game.execute(self.room, 'guest', {'action': 'remove_lobby_player', 'targetId': 'host'})
        with self.assertRaisesRegex(ValueError, 'another player'):
            game.execute(self.room, 'host', {'action': 'remove_lobby_player', 'targetId': 'host'})
        game.execute(self.room, 'host', remove_guest)
        self.assertEqual([p['id'] for p in self.room['players']], ['host'])
        self.assertNotIn('guest', self.room['_seatKeys'])
        self.assertNotIn('guest', self.room['_seatAccounts'])
        self.assertNotIn('account-b', self.room['_accounts'])

        self.client.post(rejoin, json=self.guest).raise_for_status()
        game.execute(self.room, 'host', {'action': 'start'})
        with self.assertRaisesRegex(ValueError, 'before the game starts'):
            game.execute(self.room, 'host', remove_guest)

    def test_remove_lobby_player_disconnects_the_guest_seat(self):
        with TestClient(game.app) as client, client.websocket_connect(f'/ws/{self.code}') as host:
            host.send_json({'type': 'authenticate', 'playerId': 'host', 'idToken': 'account-a'})
            host.receive_json()
            with client.websocket_connect(f'/ws/{self.code}') as guest:
                guest.send_json({'type': 'authenticate', **self.guest})
                guest.receive_json()
                host.receive_json()
                host.send_json({'type': 'action', 'action': 'remove_lobby_player', 'targetId': 'guest'})
                self.assertEqual(guest.receive()['code'], 4403)
                room = host.receive_json()['room']
                self.assertEqual([p['id'] for p in room['players']], ['host'])
            with client.websocket_connect(f'/ws/{self.code}') as removed:
                removed.send_json({'type': 'authenticate', **self.guest})
                self.assertEqual(removed.receive()['code'], 4401)

    def test_landing_is_hidden_until_pawn_arrives(self):
        game.execute(self.room,'host',{'action':'start'})
        with patch.object(game.random,'randint',side_effect=[1,2]):game.execute(self.room,'host',{'action':'roll'})
        public=game.public_room(self.room,'host')
        self.assertEqual(public['phase'],'moving')
        self.assertNotIn('Starbucks',public['lastAction'])
        self.assertNotIn('Starbucks',' '.join(public['log']))
        self.assertIsNone(public['pendingSpace'])
        self.assertEqual(public['lastEvent']['path'],[1,2,3])
        self.assertGreaterEqual(public['lastEvent']['movementAt'] - public['lastEvent']['startedAt'], 2)
        with self.assertRaises(ValueError):game.execute(self.room,'host',{'action':'buy'})
        self.room['_revealAt']=time.time()-1
        self.assertEqual(game.public_room(self.room,'host')['phase'],'buy')
        game.execute(self.room,'host',{'action':'buy'})
        self.assertEqual(self.room['owned']['3'],'host')
        self.assertEqual((self.room['phase'], self.room['currentPlayerId']), ('roll', 'guest'))
        self.assertEqual(self.room['logPlayerIds'][-2:], [{'ids': ['host']}, {'ids': ['guest']}])
        self.assertEqual((self.room['lastEvent']['kind'], self.room['lastEvent']['space'], self.room['lastEvent']['amount']), ('buy', 3, 60))
        self.assertTrue(any(call.kwargs.get('propertiesBought')==1 for call in self.stats.call_args_list))
    def test_chest_is_hidden_then_waits_to_apply_cash_until_the_card_returns(self):
        game.execute(self.room, 'host', {'action': 'start'})
        with patch.object(game.random, 'randint', side_effect=[1, 1]), patch.object(game.random, 'choice', return_value=('Bank error. Collect $200.', 200)):
            game.execute(self.room, 'host', {'action': 'roll'})
        self.assertIsNone(game.public_room(self.room, 'guest')['pendingCard'])
        self.assertEqual(self.room['players'][0]['cash'], 1500)
        self.room['_revealAt'] = time.time() - 1
        card = game.public_room(self.room, 'guest')['pendingCard']
        self.assertEqual((card['deck'], card['space']), ('chest', 2))
        self.assertIsNone(self.room['turnDeadline'])
        packet = {'action': 'continue_card', 'cardId': card['id']}
        with self.assertRaises(ValueError):
            game.execute(self.room, 'guest', packet)
        game.execute(self.room, 'host', packet)
        self.assertFalse(game.tick_board_card(self.room, card['closingAt'] - .01))
        self.assertEqual(self.room['players'][0]['cash'], 1500)
        self.assertTrue(game.tick_board_card(self.room, card['closingAt']))
        self.assertEqual(self.room['players'][0]['cash'], 1700)
        self.assertEqual((self.room['phase'], self.room['currentPlayerId']), ('roll', 'host'))
        with self.assertRaises(ValueError):
            game.execute(self.room, 'host', packet)

    def test_chance_jail_moves_in_a_second_animation(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['players'][0]['position'] = 5
        with patch.object(game.random, 'randint', side_effect=[1, 1]), patch.object(game.random, 'choice', return_value=('Go directly to Jail.', 'jail')):
            game.execute(self.room, 'host', {'action': 'roll'})
        self.assertEqual(self.room['players'][0]['position'], 7)
        self.assertEqual(self.room['lastEvent']['path'], [6, 7])
        self.room['_revealAt'] = time.time() - 1
        card = self.room['pendingCard']
        game.execute(self.room, 'host', {'action': 'continue_card', 'cardId': card['id']})
        self.assertEqual(self.room['players'][0]['position'], 7)
        game.tick_board_card(self.room, card['closingAt'])
        event = self.room['lastEvent']
        self.assertEqual((event['kind'], event['from'], event['to'], event['path']), ('card_move', 7, 10, [10]))
        self.assertTrue(self.room['players'][0]['jailed'])
        self.assertEqual(game.public_room(self.room, 'guest')['phase'], 'moving')

    def test_card_timeout_and_chained_draw(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['players'][0]['position'] = 30
        with patch.object(game.random, 'randint', side_effect=[2, 4]), patch.object(game.random, 'choice', return_value=('Go back three spaces.', 'back:3')):
            game.execute(self.room, 'host', {'action': 'roll'})
        first = self.room['pendingCard']
        self.assertTrue(game.tick_board_card(self.room, first['deadline']))
        with patch.object(game.random, 'choice', return_value=('Pay school fees of $100.', -100)):
            self.assertTrue(game.tick_board_card(self.room, first['closingAt']))
        self.assertEqual(self.room['lastEvent']['path'], [35, 34, 33])
        second = self.room['pendingCard']
        self.assertEqual((second['deck'], second['space']), ('chest', 33))
        self.assertIsNone(game.public_room(self.room, 'host')['pendingCard'])
        self.room['_revealAt'] = time.time() - 1
        game.execute(self.room, 'host', {'action': 'continue_card', 'cardId': second['id']})
        game.tick_board_card(self.room, second['closingAt'])
        self.assertEqual(self.room['players'][0]['cash'], 1400)

    def test_alternative_boards_share_card_purchase_auction_and_trade_flow(self):
        examples = [('f1', 'Las Vegas', 'Monaco', 'Safety Car'), ('places', 'Marrakesh', 'Paris', 'Atlantic Rail')]
        for theme, first_deed, destination, transport in examples:
            with self.subTest(board=theme):
                room = deepcopy(self.room)
                game.execute(room, 'host', {'action': 'choose_theme', 'theme': theme})
                game.execute(room, 'host', {'action': 'start'})
                self.assertEqual(len(room['board']), 40)
                self.assertEqual(room['board'][5]['name'], transport)

                with patch.object(game.random, 'randint', side_effect=[1, 2]):
                    game.execute(room, 'host', {'action': 'roll'})
                room['_revealAt'] = time.time() - 1
                self.assertEqual(room['board'][room['pendingSpace']]['name'], first_deed)
                self.assertEqual(game.public_room(room)['board'][3]['rents'][0], 2)
                game.execute(room, 'host', {'action': 'buy'})
                self.assertEqual(room['currentPlayerId'], 'guest')

                game.player_by_id(room, 'guest')['position'] = 5
                with patch.object(game.random, 'randint', side_effect=[1, 1]), patch.object(game.random, 'choice', return_value=('Advance to NVIDIA.', 'advance:39')):
                    game.execute(room, 'guest', {'action': 'roll'})
                self.assertIsNone(game.public_room(room)['pendingCard'])
                room['_revealAt'] = time.time() - 1
                card = game.public_room(room)['pendingCard']
                self.assertEqual(card['description'], f'Advance to {destination}.')
                game.execute(room, 'guest', {'action': 'continue_card', 'cardId': card['id']})
                game.tick_board_card(room, card['closingAt'])
                self.assertEqual((room['lastEvent']['kind'], room['lastEvent']['to']), ('card_move', 39))
                room['_revealAt'] = time.time() - 1

                game.execute(room, 'guest', {'action': 'decline'})
                game.execute(room, 'host', {'action': 'bid', 'amount': room['board'][39]['price']})
                game.execute(room, 'guest', {'action': 'pass_bid'})
                self.assertTrue(any(f'wins {destination}' in entry for entry in room['log']))
                self.assertEqual((room['phase'], room['currentPlayerId']), ('roll', 'guest'))
                self.assertEqual(room['owned'], {'3': 'host', '39': 'host'})

                game.execute(room, 'host', {'action': 'propose_trade', 'targetId': 'guest', 'offerProperties': [39], 'requestCash': 25})
                offer = game.public_room(room, 'third')['pendingTrade']
                self.assertEqual(offer['offerProperties'], [39])
                game.execute(room, 'guest', {'action': 'accept_trade', 'tradeId': offer['id']})
                self.assertEqual(room['owned']['39'], 'guest')

    def test_public_trade_terms_link_to_offer_and_accepted_log(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['owned'] = {'1': 'host', '6': 'guest'}
        self.room['players'][0]['properties'] = [1]
        self.room['players'][1]['properties'] = [6]
        self.room['currentPlayerId'] = 'guest'
        offer = {'action': 'propose_trade', 'targetId': 'guest', 'offerCash': 75,
                 'offerProperties': [1, 1], 'requestProperties': [6], 'shared': False}
        game.execute(self.room, 'host', offer)
        public = game.public_room(self.room, 'spectator')
        trade = public['pendingTrade']
        self.assertEqual((trade['offerProperties'], trade['offerCash']), ([1], 75))
        self.assertEqual(public['logTradeIds'][-1], trade['id'])
        with self.assertRaisesRegex(ValueError, 'recipient'):
            game.execute(self.room, 'host', {'action': 'accept_trade', 'tradeId': trade['id']})
        game.execute(self.room, 'guest', {'action': 'accept_trade', 'tradeId': trade['id']})
        self.assertEqual(self.room['owned'], {'1': 'guest', '6': 'host'})
        self.assertEqual([p['cash'] for p in self.room['players']], [1425, 1575])
        view = game.public_room(self.room, 'spectator')
        self.assertEqual((view['deals'][0]['status'], view['logTradeIds'][-1]), ('accepted', trade['id']))
        with self.assertRaises(ValueError):
            game.execute(self.room, 'guest', {'action': 'accept_trade', 'tradeId': trade['id']})

    def test_withdraw_reject_counter_and_stale_commands(self):
        game.execute(self.room, 'host', {'action': 'start'})
        offer = {'action': 'propose_trade', 'targetId': 'guest', 'offerCash': 50}
        game.execute(self.room, 'host', offer)
        first = self.room['pendingTrade']['id']
        with self.assertRaisesRegex(ValueError, 'sender'):
            game.execute(self.room, 'guest', {'action': 'cancel_trade', 'tradeId': first})
        game.execute(self.room, 'host', {'action': 'cancel_trade', 'tradeId': first})
        game.execute(self.room, 'host', offer)
        second = self.room['pendingTrade']['id']
        with self.assertRaisesRegex(ValueError, 'no longer open'):
            game.execute(self.room, 'guest', {'action': 'reject_trade', 'tradeId': first})
        bad_counter = {'action': 'propose_trade', 'targetId': 'host', 'offerCash': 9000, 'counterTradeId': second}
        with self.assertRaisesRegex(ValueError, 'cash'):
            game.execute(self.room, 'guest', bad_counter)
        self.assertEqual(self.room['pendingTrade']['id'], second)
        game.execute(self.room, 'guest', {**bad_counter, 'offerCash': 25})
        third = self.room['pendingTrade']['id']
        self.assertEqual(self.room['logTradeIds'][-2:], [second, third])
        game.execute(self.room, 'host', {'action': 'reject_trade', 'tradeId': third})
        self.assertEqual([deal['status'] for deal in self.room['deals']], ['withdrawn', 'countered', 'rejected'])
        self.assertIsNone(self.room['pendingTrade'])

    def test_existing_private_offer_and_history_stay_private(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['pendingTrade'] = {'fromId': 'host', 'toId': 'guest', 'shared': False, 'offerCash': 11,
                                     'requestCash': 0, 'offerProperties': [], 'requestProperties': []}
        self.assertNotIn('offerCash', game.public_room(self.room, 'spectator')['pendingTrade'])
        game.execute(self.room, 'guest', {'action': 'reject_trade'})
        archived = game.public_room(self.room, 'spectator')['deals'][0]
        self.assertTrue(archived['private'])
        self.assertNotIn('offerCash', archived)
        self.assertEqual(game.public_room(self.room, 'host')['deals'][0]['offerCash'], 11)

    def start_test_auction(self):
        game.execute(self.room, 'host', {'action': 'start'})
        self.room.update(phase='buy', pendingSpace=3)
        game.execute(self.room, 'host', {'action': 'decline'})

    def test_auction_open_bids_rebids_and_non_turn_winner(self):
        self.start_test_auction()
        auction = self.room['auction']
        self.assertEqual(auction['openingBid'], 60)
        self.assertIsNone(self.room['turnDeadline'])
        with self.assertRaisesRegex(ValueError, 'Bid at least'):
            game.execute(self.room, 'guest', {'action': 'bid', 'amount': 59})
        old_deadline = auction['deadline']
        with patch.object(game.time, 'time', return_value=old_deadline - 1):
            game.execute(self.room, 'guest', {'action': 'bid', 'amount': 60})
        self.assertGreater(auction['deadline'], old_deadline)
        game.execute(self.room, 'host', {'action': 'bid', 'amount': 61})
        game.execute(self.room, 'guest', {'action': 'bid', 'amount': 62})
        self.assertEqual(self.room['currentPlayerId'], 'host')
        self.assertEqual(self.room['players'][1]['cash'], 1500)
        game.execute(self.room, 'host', {'action': 'pass_bid'})
        self.assertEqual(self.room['owned']['3'], 'guest')
        self.assertEqual(self.room['players'][1]['cash'], 1438)
        sale = self.room['lastEvent']
        self.assertEqual((sale['kind'], sale['playerId'], sale['space'], sale['amount']), ('buy', 'guest', 3, 62))
        self.assertEqual(self.room['phase'], 'roll')
        self.assertEqual(self.room['currentPlayerId'], 'guest')
        self.assertIsNotNone(self.room['turnDeadline'])

    def test_auction_clock_settles_no_bids_even_with_unlimited_turns(self):
        self.room['settings']['turnSeconds'] = 0
        self.start_test_auction()
        self.room['players'][0]['connected'] = True
        self.room['auction']['deadline'] = time.time() - 1
        with self.assertRaisesRegex(ValueError, 'closed'):
            game.execute(self.room, 'guest', {'action': 'bid', 'amount': 60})

        async def run_clock():
            task = asyncio.create_task(game.room_clock())
            await asyncio.sleep(1.2)
            task.cancel()
            with self.assertRaises(asyncio.CancelledError):
                await task

        asyncio.run(run_clock())
        self.assertIsNone(self.room['auction'])
        self.assertNotIn('3', self.room['owned'])
        self.assertTrue(any('stays with the Bank' in entry for entry in self.room['log']))
        self.assertEqual((self.room['phase'], self.room['currentPlayerId']), ('roll', 'guest'))

    def add_third_player(self):
        response = self.client.post(f'/api/rooms/{self.code}/join', json={
            'playerId': 'third', 'seatKey': 't' * 32, 'name': 'Third',
        })
        self.assertEqual(response.status_code, 200)

    def test_quit_returns_assets_and_ends_two_player_match(self):
        game.execute(self.room, 'host', {'action': 'start'})
        host, guest = self.room['players']
        host.update(cash=800, properties=[1, 6], getOutCards=2)
        self.room.update(owned={'1': 'host', '6': 'host'}, buildings={'1': 2}, mortgaged=[6])
        game.execute(self.room, 'host', {'action': 'quit_game'})
        self.assertTrue(host['quit'])
        self.assertEqual((host['cash'], host['properties'], host['getOutCards']), (0, [], 0))
        self.assertEqual((self.room['owned'], self.room['buildings'], self.room['mortgaged']), ({}, {}, []))
        self.assertEqual(guest['cash'], 1500)
        self.assertEqual(self.room['status'], 'finished')
        self.assertIsNone(self.room['auction'])
        with self.assertRaises(ValueError):
            game.execute(self.room, 'host', {'action': 'quit_game'})

    def test_quit_queues_deeds_and_resumes_another_players_purchase(self):
        self.add_third_player()
        game.execute(self.room, 'host', {'action': 'start'})
        guest = self.room['players'][1]
        guest['properties'] = [1, 6]
        self.room.update(phase='buy', pendingSpace=3, owned={'1': 'guest', '6': 'guest'})
        self.room['pendingTrade'] = {'fromId': 'third', 'toId': 'guest'}
        self.room['turnDeadline'] = time.time() + 11
        game.execute(self.room, 'guest', {'action': 'quit_game'})
        self.assertIsNone(self.room['pendingTrade'])
        self.assertEqual(self.room['auction']['space'], 1)
        with self.assertRaises(ValueError):
            game.execute(self.room, 'guest', {'action': 'bid', 'amount': 60})
        game.execute(self.room, 'third', {'action': 'bid', 'amount': 60})
        game.execute(self.room, 'host', {'action': 'pass_bid'})
        self.assertEqual(self.room['auction']['space'], 6)
        game.execute(self.room, 'third', {'action': 'pass_bid'})
        game.execute(self.room, 'host', {'action': 'pass_bid'})
        self.assertEqual(self.room['owned'], {'1': 'third'})
        self.assertEqual(self.room['currentPlayerId'], 'host')
        self.assertEqual((self.room['phase'], self.room['pendingSpace']), ('buy', 3))
        self.assertAlmostEqual(self.room['turnDeadline'] - time.time(), 11, delta=1)

    def test_quitting_high_bidder_restarts_auction_and_passes_the_turn(self):
        self.add_third_player()
        self.start_test_auction()
        game.execute(self.room, 'host', {'action': 'bid', 'amount': 70})
        game.execute(self.room, 'host', {'action': 'quit_game'})
        self.assertEqual(self.room['currentPlayerId'], 'guest')
        self.assertIsNone(self.room['auction']['highBidder'])
        game.execute(self.room, 'guest', {'action': 'bid', 'amount': 60})
        game.execute(self.room, 'third', {'action': 'pass_bid'})
        self.assertEqual(self.room['owned'], {'3': 'guest'})
        self.assertEqual(self.room['phase'], 'roll')
        self.assertEqual(self.room['turn'], 2)

    def test_disconnect_is_per_player_and_same_account_can_reconnect(self):
        with self.client.websocket_connect(f'/ws/{self.code}') as host:
            host.send_json({'type':'authenticate','playerId':'host','idToken':'account-a'})
            self.assertTrue(host.receive_json()['room']['players'][0]['connected'])
            with self.client.websocket_connect(f'/ws/{self.code}') as guest:
                guest.send_json({'type':'authenticate','playerId':'guest','seatKey':'g'*32})
                guest.receive_json()
                host.receive_json()
            packet=host.receive_json()['room']
            self.assertTrue(packet['players'][0]['connected'])
            self.assertFalse(packet['players'][1]['connected'])
        self.assertFalse(self.room['players'][0]['connected'])
    def test_winner_stat_is_not_duplicated(self):
        self.room['players'][1]['bankrupt']=True
        game.finish_if_one_left(self.room)
        game.finish_if_one_left(self.room)
        wins=[c for c in self.stats.call_args_list if c.kwargs.get('wins')]
        self.assertEqual(len(wins),1)
    def test_resolved_landing_advances_without_a_turn_timer(self):
        self.room['settings']['turnSeconds'] = 0
        game.execute(self.room, 'host', {'action': 'start'})
        self.room['players'][0]['connected'] = True
        self.room['players'][0]['position'] = 17
        with patch.object(game.random, 'randint', side_effect=[1, 2]):
            game.execute(self.room, 'host', {'action': 'roll'})
        self.assertEqual(self.room['currentPlayerId'], 'host')
        self.assertEqual(game.public_room(self.room)['phase'], 'moving')
        self.room['_revealAt'] = time.time() - 1
        async def run_clock():
            task=asyncio.create_task(game.room_clock())
            await asyncio.sleep(1.2)
            task.cancel()
            try:await task
            except asyncio.CancelledError:pass
        asyncio.run(run_clock())
        self.assertEqual(self.room['currentPlayerId'],'guest')
        self.assertEqual(self.room['phase'],'roll')
    def test_empty_table_pauses_instead_of_playing_without_people(self):
        game.execute(self.room,'host',{'action':'settings','startingCash':1500,'turnSeconds':30})
        game.execute(self.room,'host',{'action':'start'})
        self.room['turnDeadline']=time.time()-2
        async def run_clock():
            task=asyncio.create_task(game.room_clock())
            await asyncio.sleep(1.2)
            task.cancel()
            try:await task
            except asyncio.CancelledError:pass
        asyncio.run(run_clock())
        self.assertEqual(self.room['phase'],'roll')
        self.assertIsNone(self.room['dice'])
        self.assertIn('_clockPausedAt',self.room)

if __name__=='__main__':unittest.main()
